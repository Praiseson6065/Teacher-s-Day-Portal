from pydantic import BaseModel, EmailStr
from typing import Optional
from datetime import datetime

class UserBase(BaseModel):
    name: str
    email: EmailStr
    roll_number: str
    mobile_number: str
    food_paid: bool = False

class UserCreate(UserBase):
    pass

class User(UserBase):
    id: int
    is_validated: bool
    created_at: datetime
    validated_at: Optional[datetime] = None

    class Config:
        from_attributes = True

class QRValidation(BaseModel):
    qr_code: str

class Token(BaseModel):
    access_token: str
    token_type: str
    user_type: str

class PasswordChange(BaseModel):
    current_password: str
    new_password: str

class AdminStatus(BaseModel):
    email: str
    name: str
    is_admin: bool
    created_at: datetime
