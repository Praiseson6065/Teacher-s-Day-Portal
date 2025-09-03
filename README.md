# Teacher's Day Portal

A comprehensive portal for managing Teacher's Day events with user registration, QR code generation, and validation system.

## Features

### Admin Portal
- Add users with email, name, roll numbers, mobile numbers, and food payment status
- Automatic password generation (first 5 digits of mobile + roll number)
- Email notifications with login credentials and QR codes
- QR code scanner for event validation
- View all users and validated users
- Reset validations for new events

### User Portal
- User login with generated credentials
- View profile information
- Download personal QR code
- Check validation status

### Technical Features
- PostgreSQL database for data persistence
- JWT authentication
- QR code generation and validation
- Email service for credential delivery
- Docker containerization
- Responsive web design

## Technology Stack

- **Backend**: Python (FastAPI)
- **Frontend**: Next.js (React/TypeScript)
- **Database**: PostgreSQL
- **Authentication**: JWT tokens
- **Email**: SMTP (configurable)
- **QR Codes**: Python qrcode library
- **Styling**: Tailwind CSS
- **Deployment**: Docker Compose

## Setup Instructions

### Prerequisites
- Docker and Docker Compose
- Git

### 1. Clone and Setup

```bash
cd /home/praiseson/Desktop/Projects/Teacher'sDay
```

### 2. Configure Environment Variables

Edit the `docker-compose.yaml` file and update the following environment variables in the backend service:

```yaml
environment:
  DATABASE_URL: postgresql://admin:password123@postgres:5432/teachers_day
  ADMIN_EMAIL: admin@teachersday.com  # Change this to your admin email
  EMAIL_HOST: smtp.gmail.com
  EMAIL_PORT: 587
  EMAIL_USER: your-email@gmail.com    # Your Gmail address
  EMAIL_PASSWORD: your-app-password   # Gmail app password (not regular password)
```

### 3. Gmail App Password Setup (for email functionality)

1. Enable 2-factor authentication on your Gmail account
2. Go to Google Account settings > Security > App passwords
3. Generate an app password for "Mail"
4. Use this app password in the `EMAIL_PASSWORD` field

### 4. Build and Run

```bash
# Build and start all services
docker compose up --build

# Or run in background
docker compose up --build -d
```

### 5. Access the Application

- **Frontend**: http://localhost:3000
- **Backend API**: http://localhost:8000
- **API Documentation**: http://localhost:8000/docs

### 6. Admin Login

Use the email address specified in `ADMIN_EMAIL` with any password to create the admin account, or modify the backend code to create a default admin user.

## Usage Guide

### For Administrators

1. **Login**: Use your admin email address
2. **Add Users**: 
   - Go to "Add User" tab
   - Fill in user details (name, email, roll number, mobile, food payment status)
   - System generates password automatically
   - User receives email with credentials and QR code
3. **Scan QR Codes**: 
   - Use "QR Scanner" tab
   - Allow camera permissions
   - Scan user QR codes for validation
4. **Manage Users**: 
   - View all users in "All Users" tab
   - Check validated users in "Validated Users" tab
   - Reset validations for new events

### For Users

1. **Login**: Use email and password received via email
2. **View Profile**: Check personal information and payment status
3. **QR Code**: Download QR code for event validation
4. **Validation**: Show QR code to admin for event entry

## API Endpoints

### Authentication
- `POST /token` - User login

### Admin Endpoints
- `POST /admin/users/` - Add new user
- `GET /admin/users/` - Get all users
- `POST /admin/validate-qr` - Validate QR code
- `GET /admin/validated-users/` - Get validated users
- `POST /admin/reset-validations` - Reset all validations

### User Endpoints
- `GET /user/profile` - Get user profile
- `GET /user/qr-code` - Get user QR code

## Database Schema

### Users Table
- `id` - Primary key
- `name` - User full name
- `email` - User email (unique)
- `roll_number` - Student roll number (unique)
- `mobile_number` - Mobile number
- `food_paid` - Food payment status
- `hashed_password` - Encrypted password
- `qr_code` - QR code data
- `is_validated` - Validation status
- `created_at` - Account creation timestamp
- `validated_at` - Validation timestamp

## Security Features

- JWT token-based authentication
- Password hashing with bcrypt
- Admin-only access controls
- Secure QR code generation
- SQL injection prevention
- CORS protection

## Customization

### Styling
- Modify `frontend/app/globals.css` for custom styles
- Update Tailwind configuration in `frontend/tailwind.config.js`

### Email Templates
- Edit `backend/email_service.py` to customize email content

### QR Code Format
- Modify `backend/qr_generator.py` to change QR code data structure

## Troubleshooting

### Common Issues

1. **Email not working**:
   - Check Gmail app password setup
   - Verify SMTP settings
   - Check firewall/network restrictions

2. **Database connection issues**:
   - Ensure PostgreSQL container is running
   - Check database credentials
   - Verify network connectivity

3. **Camera not working**:
   - Allow camera permissions in browser
   - Use HTTPS for camera access (in production)
   - Fall back to manual QR input

4. **Authentication errors**:
   - Check JWT secret key
   - Verify token expiration
   - Clear browser cookies

### Logs

```bash
# View all logs
docker compose logs

# View specific service logs
docker compose logs backend
docker compose logs frontend
docker compose logs postgres
```

## Production Deployment

### Security Considerations
1. Change default passwords and secret keys
2. Use environment variables for sensitive data
3. Enable HTTPS
4. Set up proper firewall rules
5. Regular database backups
6. Update dependencies regularly

### Performance Optimization
1. Use production database settings
2. Enable caching
3. Optimize images and assets
4. Use CDN for static files
5. Monitor resource usage

## License

This project is created for educational purposes. Please ensure compliance with your institution's policies.

## Support

For issues and questions:
1. Check the troubleshooting section
2. Review Docker logs
3. Verify configuration settings
4. Test with minimal setup first
