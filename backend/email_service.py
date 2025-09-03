import aiosmtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from email.mime.base import MIMEBase
from email import encoders
import qrcode
from io import BytesIO
import base64
import json
import os

async def send_user_credentials(email: str, name: str, password: str, qr_data: str):
    try:
        # Email configuration
        smtp_server = os.getenv("EMAIL_HOST", "smtp.gmail.com")
        smtp_port = int(os.getenv("EMAIL_PORT", "587"))
        smtp_user = os.getenv("EMAIL_USER")
        smtp_password = os.getenv("EMAIL_PASSWORD")
        
        if not smtp_user or not smtp_password:
            print("Email credentials not configured")
            return
        
        # Create message
        msg = MIMEMultipart()
        msg['From'] = smtp_user
        msg['To'] = email
        msg['Subject'] = "Welcome to Teacher's Day Event - Your Login Credentials"
        
        # Generate QR code image
        qr_image_base64 = generate_qr_image(qr_data)
        
        # Email body
        body = f"""
        Dear {name},

        Welcome to the Teacher's Day Event Portal!

        Your login credentials are:
        Email: {email}
        Password: {password}

        Please use these credentials to log into the portal. Your QR code for event validation is attached to this email.

        You can also access your QR code anytime by logging into the portal.

        Best regards,
        Teacher's Day Event Team
        """
        
        msg.attach(MIMEText(body, 'plain'))
        
        # Attach QR code as image
        if qr_image_base64:
            qr_attachment = MIMEBase('application', 'octet-stream')
            qr_attachment.set_payload(base64.b64decode(qr_image_base64))
            encoders.encode_base64(qr_attachment)
            qr_attachment.add_header(
                'Content-Disposition',
                f'attachment; filename="qr_code_{name.replace(" ", "_")}.png"'
            )
            msg.attach(qr_attachment)
        
        # Send email
        await aiosmtplib.send(
            msg,
            hostname=smtp_server,
            port=smtp_port,
            start_tls=True,
            username=smtp_user,
            password=smtp_password,
        )
        
        print(f"Email sent successfully to {email}")
        
    except Exception as e:
        print(f"Failed to send email to {email}: {str(e)}")

def generate_qr_image(qr_data: str) -> str:
    try:
        # Generate QR code
        qr = qrcode.QRCode(
            version=1,
            error_correction=qrcode.constants.ERROR_CORRECT_L,
            box_size=10,
            border=4,
        )
        qr.add_data(qr_data)
        qr.make(fit=True)

        # Create QR code image
        img = qr.make_image(fill_color="black", back_color="white")
        
        # Convert to base64 string
        buffered = BytesIO()
        img.save(buffered, format="PNG")
        img_str = base64.b64encode(buffered.getvalue()).decode()
        
        return img_str
    except Exception as e:
        print(f"Failed to generate QR image: {str(e)}")
        return None
