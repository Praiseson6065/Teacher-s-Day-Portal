from sqlalchemy.orm import Session
from sqlalchemy.sql import func
import models, schemas
from auth import get_password_hash
from datetime import datetime

def get_user(db: Session, user_id: int):
    return db.query(models.User).filter(models.User.id == user_id).first()

def get_user_by_email(db: Session, email: str):
    return db.query(models.User).filter(models.User.email == email).first()

def get_user_by_roll_number(db: Session, roll_number: str):
    return db.query(models.User).filter(models.User.roll_number == roll_number).first()

def get_user_by_qr_code(db: Session, qr_code: str):
    return db.query(models.User).filter(models.User.qr_code == qr_code).first()

def get_users(db: Session, skip: int = 0, limit: int = 100):
    return db.query(models.User).offset(skip).limit(limit).all()

def get_validated_users(db: Session):
    return db.query(models.User).filter(models.User.is_validated == True).all()

def create_user(db: Session, user: schemas.UserCreate, password: str):
    hashed_password = get_password_hash(password)
    db_user = models.User(
        name=user.name,
        email=user.email,
        roll_number=user.roll_number,
        mobile_number=user.mobile_number,
        food_paid=user.food_paid,
        hashed_password=hashed_password
    )
    db.add(db_user)
    db.commit()
    db.refresh(db_user)
    return db_user

def update_user_qr_code(db: Session, user_id: int, qr_code: str):
    db.query(models.User).filter(models.User.id == user_id).update({"qr_code": qr_code})
    db.commit()

def validate_user(db: Session, user_id: int):
    db.query(models.User).filter(models.User.id == user_id).update({
        "is_validated": True,
        "validated_at": datetime.utcnow()
    })
    db.commit()

def reset_all_validations(db: Session):
    db.query(models.User).update({
        "is_validated": False,
        "validated_at": None
    })
    db.commit()

def create_admin_user(db: Session, email: str, password: str, name: str = "Administrator"):
    """Create or update admin user with the given credentials"""
    hashed_password = get_password_hash(password)
    
    # Check if admin user already exists
    existing_admin = db.query(models.User).filter(models.User.email == email).first()
    
    if existing_admin:
        # Update existing admin user password
        existing_admin.hashed_password = hashed_password
        existing_admin.name = name
        db.commit()
        db.refresh(existing_admin)
        return existing_admin
    else:
        # Create new admin user
        admin_user = models.User(
            name=name,
            email=email,
            roll_number="ADMIN001",  # Special roll number for admin
            mobile_number="0000000000",  # Placeholder mobile
            food_paid=True,  # Admin doesn't need to pay
            hashed_password=hashed_password,
            is_validated=True,  # Admin is always validated
            validated_at=datetime.utcnow()
        )
        db.add(admin_user)
        db.commit()
        db.refresh(admin_user)
        return admin_user

def ensure_admin_user_exists(db: Session, email: str, password: str):
    """Ensure admin user exists in database with correct credentials"""
    try:
        return create_admin_user(db, email, password)
    except Exception as e:
        print(f"Error creating admin user: {e}")
        return None
