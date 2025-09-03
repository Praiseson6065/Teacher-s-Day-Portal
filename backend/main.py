from fastapi import FastAPI, Depends, HTTPException, status, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from sqlalchemy.orm import Session
from typing import List
import models, schemas, crud, database
from database import SessionLocal, engine
from auth import verify_password, get_password_hash, create_access_token, verify_token
import qr_generator
import email_service
import os
from dotenv import load_dotenv
import json
import csv
from io import StringIO

# Load environment variables
load_dotenv()

models.Base.metadata.create_all(bind=engine)

app = FastAPI(title="Teacher's Day Portal API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="token")

# Bootstrap admin user on startup
@app.on_event("startup")
async def startup_event():
    """Create admin user on application startup"""
    db = SessionLocal()
    try:
        admin_email = os.getenv("ADMIN_EMAIL", "admin@teachersday.com")
        admin_password = os.getenv("ADMIN_PASSWORD", "admin123")
        
        admin_user = crud.ensure_admin_user_exists(db, admin_email, admin_password)
        if admin_user:
            print(f"✓ Admin user ready: {admin_email}")
        else:
            print("✗ Failed to create admin user")
    except Exception as e:
        print(f"Error during startup: {e}")
    finally:
        db.close()

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)):
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    
    payload = verify_token(token)
    if payload is None:
        raise credentials_exception
    
    email: str = payload.get("sub")
    if email is None:
        raise credentials_exception
    
    user = crud.get_user_by_email(db, email=email)
    if user is None:
        raise credentials_exception
    return user

def get_current_admin(current_user: models.User = Depends(get_current_user)):
    admin_email = os.getenv("ADMIN_EMAIL", "admin@teachersday.com")
    if current_user.email != admin_email:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required"
        )
    return current_user

def _maybe_migrate_qr(db: Session, user: models.User):
    """Legacy migration removed; ensure QR exists only."""
    return

@app.post("/token")
async def login_for_access_token(form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    # First, check if this is an admin login attempt
    admin_email = os.getenv("ADMIN_EMAIL", "admin@teachersday.com")
    admin_password = os.getenv("ADMIN_PASSWORD", "admin123")
    
    if form_data.username == admin_email:
        # Admin login - check against environment variable first
        if form_data.password == admin_password:
            # Ensure admin user exists in database
            admin_user = crud.ensure_admin_user_exists(db, admin_email, admin_password)
            if admin_user:
                access_token = create_access_token(data={"sub": admin_user.email})
                return {"access_token": access_token, "token_type": "bearer", "user_type": "admin"}
        
        # Also check if admin exists in database with hashed password
        user = crud.get_user_by_email(db, email=form_data.username)
        if user and verify_password(form_data.password, user.hashed_password):
            access_token = create_access_token(data={"sub": user.email})
            return {"access_token": access_token, "token_type": "bearer", "user_type": "admin"}
    else:
        # Regular user login
        user = crud.get_user_by_email(db, email=form_data.username)
        if user and verify_password(form_data.password, user.hashed_password):
            access_token = create_access_token(data={"sub": user.email})
            return {"access_token": access_token, "token_type": "bearer", "user_type": "user"}
    
    # Login failed
    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Incorrect email or password",
        headers={"WWW-Authenticate": "Bearer"},
    )

@app.post("/admin/users/", response_model=schemas.User)
async def create_user(user: schemas.UserCreate, db: Session = Depends(get_db), current_admin: models.User = Depends(get_current_admin)):
    # Check if user already exists
    existing_user = crud.get_user_by_email(db, email=user.email)
    if existing_user:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    existing_user = crud.get_user_by_roll_number(db, roll_number=user.roll_number)
    if existing_user:
        raise HTTPException(status_code=400, detail="Roll number already exists")
    
    # Generate password (first 5 digits of mobile + roll number)
    mobile_digits = user.mobile_number[:5]
    password = mobile_digits + user.roll_number
    
    # Create user
    db_user = crud.create_user(db=db, user=user, password=password)
    
    # Generate QR code
    qr_data = qr_generator.generate_qr_code(db_user.id, db_user.email, db_user.roll_number)
    crud.update_user_qr_code(db, db_user.id, qr_data)
    
    # Send email with password and QR code
    await email_service.send_user_credentials(user.email, user.name, password, qr_data)
    
    return db_user

@app.post("/admin/users/bulk-upload")
async def bulk_upload_users(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_admin: models.User = Depends(get_current_admin)
):
    if not file.filename.lower().endswith('.csv'):
        raise HTTPException(status_code=400, detail="Only CSV files are accepted")
    try:
        raw = (await file.read()).decode('utf-8-sig')  # handle BOM
    except Exception:
        raise HTTPException(status_code=400, detail="Unable to read uploaded file")
    if not raw.strip():
        raise HTTPException(status_code=400, detail="CSV file is empty")

    max_rows = int(os.getenv("BULK_UPLOAD_MAX", "1000"))
    reader = csv.DictReader(StringIO(raw))
    required_cols = {"name", "email", "roll_number", "mobile_number"}
    missing = required_cols - set([c.strip() for c in reader.fieldnames or []])
    if missing:
        raise HTTPException(status_code=400, detail=f"Missing required columns: {', '.join(sorted(missing))}")

    results = []
    seen_emails = set()
    seen_rolls = set()
    total = 0
    created = 0
    skipped = 0
    errors = 0

    for idx, row in enumerate(reader, start=2):  # start=2 (header row is 1)
        if total >= max_rows:
            results.append({"row": idx, "status": "error", "reason": f"Row limit {max_rows} exceeded"})
            errors += 1
            break
        total += 1
        name = (row.get('name') or '').strip()
        email = (row.get('email') or '').strip()
        roll = (row.get('roll_number') or '').strip()
        mobile = (row.get('mobile_number') or '').strip()
        food_paid_raw = (row.get('food_paid') or '').strip().lower()
        food_paid = food_paid_raw in {"1", "true", "yes", "y", "paid"}

        # Basic validation
        if not (name and email and roll and mobile):
            results.append({"row": idx, "email": email, "status": "error", "reason": "Missing required field"})
            errors += 1
            continue
        if email in seen_emails or roll in seen_rolls:
            results.append({"row": idx, "email": email, "status": "skipped", "reason": "Duplicate in file"})
            skipped += 1
            continue
        seen_emails.add(email)
        seen_rolls.add(roll)

        # Check existing in DB
        if crud.get_user_by_email(db, email=email):
            results.append({"row": idx, "email": email, "status": "skipped", "reason": "Email already exists"})
            skipped += 1
            continue
        if crud.get_user_by_roll_number(db, roll_number=roll):
            results.append({"row": idx, "email": email, "status": "skipped", "reason": "Roll number already exists"})
            skipped += 1
            continue

        # Generate password: first 5 digits of mobile + roll (reuse logic from single create)
        password = mobile[:5] + roll
        try:
            # Create user (re-using crud logic)
            user_in = schemas.UserCreate(
                name=name,
                email=email,
                roll_number=roll,
                mobile_number=mobile,
                food_paid=food_paid
            )
            db_user = crud.create_user(db, user=user_in, password=password)
            qr_token = qr_generator.generate_qr_code(db_user.id, db_user.email, db_user.roll_number)
            crud.update_user_qr_code(db, db_user.id, qr_token)
            # Send email (best-effort)
            try:
                await email_service.send_user_credentials(db_user.email, db_user.name, password, qr_token)
            except Exception as e_mail:
                results.append({"row": idx, "email": email, "status": "created", "warning": f"Email send failed: {e_mail}"})
            else:
                results.append({"row": idx, "email": email, "status": "created"})
            created += 1
        except Exception as e:
            db.rollback()
            results.append({"row": idx, "email": email, "status": "error", "reason": str(e)})
            errors += 1

    return {
        "summary": {
            "total_rows_processed": total,
            "created": created,
            "skipped": skipped,
            "errors": errors
        },
        "results": results
    }

@app.get("/admin/users/", response_model=List[schemas.User])
def get_all_users(skip: int = 0, limit: int = 100, db: Session = Depends(get_db), current_admin: models.User = Depends(get_current_admin)):
    users = crud.get_users(db, skip=skip, limit=limit)
    return users

@app.get("/user/profile", response_model=schemas.User)
def get_user_profile(current_user: models.User = Depends(get_current_user)):
    return current_user

@app.get("/user/qr-code")
def get_user_qr_code(current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not current_user.qr_code:
        raise HTTPException(status_code=404, detail="QR code not found")
    return {"qr_code": current_user.qr_code}

@app.post("/admin/validate-qr")
async def validate_qr_code(qr_data: schemas.QRValidation, db: Session = Depends(get_db), current_admin: models.User = Depends(get_current_admin)):
    raw_code = qr_data.qr_code.strip()
    payload = qr_generator.verify_qr_token(raw_code)
    if not payload:
        raise HTTPException(status_code=404, detail="Invalid QR code")
    user = crud.get_user_by_qr_code(db, raw_code)
    if not user:
        raise HTTPException(status_code=404, detail="Invalid QR code")
    if user.is_validated:
        raise HTTPException(status_code=400, detail="User already validated for this event")
    crud.validate_user(db, user.id)
    return {
        "message": "User validated successfully",
        "user": {
            "name": user.name,
            "email": user.email,
            "roll_number": user.roll_number,
            "food_paid": user.food_paid
        }
    }

@app.get("/admin/validated-users/", response_model=List[schemas.User])
def get_validated_users(db: Session = Depends(get_db), current_admin: models.User = Depends(get_current_admin)):
    users = crud.get_validated_users(db)
    return users

@app.post("/admin/reset-validations")
def reset_all_validations(db: Session = Depends(get_db), current_admin: models.User = Depends(get_current_admin)):
    crud.reset_all_validations(db)
    return {"message": "All validations reset successfully"}

@app.post("/admin/change-password")
def change_admin_password(password_data: schemas.PasswordChange, db: Session = Depends(get_db), current_admin: models.User = Depends(get_current_admin)):
    """Change admin password"""
    # Verify current password
    if not verify_password(password_data.current_password, current_admin.hashed_password):
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    
    # Update password
    hashed_new_password = get_password_hash(password_data.new_password)
    db.query(models.User).filter(models.User.id == current_admin.id).update({
        "hashed_password": hashed_new_password
    })
    db.commit()
    
    return {"message": "Password changed successfully"}

@app.get("/admin/status")
def get_admin_status(current_admin: models.User = Depends(get_current_admin)):
    """Get admin status and information"""
    return {
        "email": current_admin.email,
        "name": current_admin.name,
        "is_admin": True,
        "created_at": current_admin.created_at
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
