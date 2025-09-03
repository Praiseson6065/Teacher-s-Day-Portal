#!/usr/bin/env python3
"""
Development server runner for Teacher's Day Portal
This script ensures proper environment setup before starting the server.
"""

import os
import sys
from pathlib import Path

# Add the backend directory to Python path
backend_dir = Path(__file__).parent
sys.path.insert(0, str(backend_dir))

# Load environment variables
from dotenv import load_dotenv
load_dotenv()

def check_database_connection():
    """Check if database is accessible and create tables if needed."""
    try:
        from database import engine, Base
        from models import User  # Import models to ensure they're registered
        
        # Create tables if they don't exist
        Base.metadata.create_all(bind=engine)
        
        # Test connection
        with engine.connect() as conn:
            print("✓ Database connection successful")
            if str(engine.url).startswith("sqlite"):
                print("  Using SQLite database for development")
            else:
                print(f"  Using database: {engine.url.database}")
        
        return True
    except Exception as e:
        print(f"✗ Database connection failed: {e}")
        return False

def check_dependencies():
    """Check if all required packages are installed."""
    import importlib.util
    
    required_packages = {
        "fastapi": "fastapi",
        "uvicorn": "uvicorn", 
        "sqlalchemy": "sqlalchemy",
        "psycopg2": "psycopg2",
        "pydantic": "pydantic",
        "passlib": "passlib",
        "jose": "python-jose",
        "qrcode": "qrcode",
        "aiosmtplib": "aiosmtplib",
        "dotenv": "python-dotenv"
    }
    
    missing_packages = []
    for import_name, package_name in required_packages.items():
        try:
            __import__(import_name)
        except ImportError:
            missing_packages.append(package_name)
    
    if missing_packages:
        print(f"✗ Missing packages: {', '.join(missing_packages)}")
        print("  Run: pip install -r requirements.txt")
        return False
    
    print("✓ All required packages are installed")
    return True

def main():
    """Main entry point for development server."""
    print("Teacher's Day Portal - Development Server")
    print("=" * 50)
    
    # Check dependencies
    if not check_dependencies():
        sys.exit(1)
    
    # Check database
    if not check_database_connection():
        print("\nNote: Database connection failed, but server will still start.")
        print("Check your .env file or ensure PostgreSQL is running.")
    
    # Import the FastAPI app
    from main import app
    
    print("\nStarting development server...")
    print("API will be available at: http://localhost:8000")
    print("API docs will be available at: http://localhost:8000/docs")
    print("Press Ctrl+C to stop the server")
    print("-" * 50)
    
    # Start the server
    import uvicorn
    uvicorn.run(
        "main:app",
        host="127.0.0.1",
        port=8000,
        reload=True,
        reload_dirs=[str(backend_dir)],
        log_level="info"
    )

if __name__ == "__main__":
    main()
