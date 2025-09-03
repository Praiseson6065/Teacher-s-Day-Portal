import qrcode
from io import BytesIO
import base64
import json
import hmac
import hashlib
import os
import time
from dotenv import load_dotenv

load_dotenv()

SECRET_KEY = os.getenv("SECRET_KEY", "change-me")

# URL-safe base64 helpers (strip padding for compactness)
def _b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode().rstrip('=')

def _b64url_decode(data: str) -> bytes:
    padding = '=' * (-len(data) % 4)
    return base64.urlsafe_b64decode(data + padding)

def _sign(message: bytes) -> str:
    signature = hmac.new(SECRET_KEY.encode(), message, hashlib.sha256).digest()
    return _b64url(signature)

# Single generator (issue) function
def generate_qr_code(user_id: int, email: str, roll_number: str) -> str:
    """Generate signed token for QR.
    Format: base64url(compact_json).base64url(hmac_sha256)
    Fields:
      uid: user id
      em: email
      rn: roll number
      typ: constant event marker
      iat: issued-at unix timestamp
    Use verify_qr_token() to validate.
    """
    if not SECRET_KEY or SECRET_KEY == "change-me":
        raise RuntimeError("SECRET_KEY not set. Configure SECRET_KEY in .env")

    payload = {
        "uid": user_id,
        "em": email,
        "rn": roll_number,
        "typ": "teachers_day_validation",
        "iat": int(time.time()),
    }
    payload_bytes = json.dumps(payload, separators=(',', ':')).encode()
    payload_b64 = _b64url(payload_bytes)
    sig = _sign(payload_b64.encode())
    token = f"{payload_b64}.{sig}"

    # Optional image generation (not returned/used directly now)
    try:
        qr = qrcode.QRCode(
            version=1,
            error_correction=qrcode.constants.ERROR_CORRECT_L,
            box_size=10,
            border=4,
        )
        qr.add_data(token)
        qr.make(fit=True)
        img = qr.make_image(fill_color="black", back_color="white")
        buffered = BytesIO()
        img.save(buffered, format="PNG")
        _ = base64.b64encode(buffered.getvalue()).decode()
    except Exception:
        # Image generation failure should not block token issuance
        pass

    return token

# Verifier (must match generator above)
def verify_qr_token(token: str):
    """Return payload dict if signature & structure valid, else None."""
    if not token or '.' not in token:
        return None
    try:
        payload_part, sig_part = token.split('.')
    except ValueError:
        return None
    expected_sig = _sign(payload_part.encode())
    if not hmac.compare_digest(expected_sig, sig_part):
        return None
    try:
        payload_bytes = _b64url_decode(payload_part)
        payload = json.loads(payload_bytes)
        if payload.get('typ') != 'teachers_day_validation':
            return None
        return payload
    except Exception:
        return None
