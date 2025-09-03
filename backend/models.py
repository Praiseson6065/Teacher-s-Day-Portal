from sqlalchemy import Column, Integer, String, Boolean, DateTime
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.sql import func

Base = declarative_base()

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, index=True)
    email = Column(String, unique=True, index=True)
    roll_number = Column(String, unique=True, index=True)
    mobile_number = Column(String)
    food_paid = Column(Boolean, default=False)
    hashed_password = Column(String)
    qr_code = Column(String, nullable=True)
    is_validated = Column(Boolean, default=False)
    created_at = Column(DateTime, default=func.now())
    validated_at = Column(DateTime, nullable=True)
