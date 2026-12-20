import os
import qrcode
from PIL import Image, ImageDraw, ImageFont

BRAND_RED = (174, 43, 43)    # #ae2b2b
DARK_TEXT = (25, 25, 25)

LOGO_PATH = "public/logo jpg.jpg.jpeg"
TARGET_URL = "https://www.ilovejinshasan.org/kusumit-updhan"
SHORT_URL = "www.ilovejinshasan.org/kusumit-updhan"


def create_circular_logo(logo_img, size):
    logo_resized = logo_img.resize((size, size), Image.Resampling.LANCZOS).convert("RGBA")
    badge_size = int(size * 1.15)
    badge = Image.new("RGBA", (badge_size, badge_size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(badge)
    draw.ellipse([0, 0, badge_size, badge_size], fill=(255, 255, 255, 255), outline=BRAND_RED, width=5)

    mask = Image.new("L", (size, size), 0)
    mask_draw = ImageDraw.Draw(mask)
    mask_draw.ellipse([0, 0, size, size], fill=255)

    offset = (badge_size - size) // 2
    badge.paste(logo_resized, (offset, offset), mask=mask)
    return badge


def generate_square_qr(url, logo_img, output_size=1200):
    qr = qrcode.QRCode(
        version=None,
        error_correction=qrcode.constants.ERROR_CORRECT_H,
        box_size=24,
        border=3,
    )
    qr.add_data(url)
    qr.make(fit=True)

    qr_img = qr.make_image(fill_color="#ae2b2b", back_color="white").convert("RGBA")
    qr_img = qr_img.resize((output_size, output_size), Image.Resampling.LANCZOS)

    logo_size = int(output_size * 0.22)
    badge = create_circular_logo(logo_img, logo_size)
    pos = ((output_size - badge.width) // 2, (output_size - badge.height) // 2)
    qr_img.paste(badge, pos, mask=badge)
    return qr_img


def generate_display_card(qr_img):
    card_w, card_h = 1200, 1680
    card = Image.new("RGBA", (card_w, card_h), (255, 255, 255, 255))
    draw = ImageDraw.Draw(card)

    font_main_title = ImageFont.truetype(r"C:/Windows/Fonts/georgiab.ttf", 58)
    font_event_sub = ImageFont.truetype(r"C:/Windows/Fonts/georgiab.ttf", 30)
    font_venue = ImageFont.truetype(r"C:/Windows/Fonts/arial.ttf", 25)
    font_badge = ImageFont.truetype(r"C:/Windows/Fonts/arialbd.ttf", 22)
    font_desc = ImageFont.truetype(r"C:/Windows/Fonts/arial.ttf", 26)
    font_url = ImageFont.truetype(r"C:/Windows/Fonts/arialbd.ttf", 26)
    font_sub = ImageFont.truetype(r"C:/Windows/Fonts/arial.ttf", 22)

    draw.rounded_rectangle([25, 25, card_w - 25, card_h - 25], radius=32, outline=BRAND_RED, width=6)
    draw.rounded_rectangle([38, 38, card_w - 38, card_h - 38], radius=24, outline=(235, 215, 215), width=2)

    tag_text = "I LOVE JINSHASAN  •  18 DAYS SUMMER CAMP"
    bbox = draw.textbbox((0, 0), tag_text, font=font_badge)
    tw = bbox[2] - bbox[0]
    badge_x = (card_w - tw) // 2
    draw.rounded_rectangle([badge_x - 22, 65, badge_x + tw + 22, 110], radius=16, fill=(250, 240, 240), outline=(230, 190, 190), width=1)
    draw.text((badge_x, 76), tag_text, font=font_badge, fill=BRAND_RED)

    title = "Kusumit Updhan"
    bbox = draw.textbbox((0, 0), title, font=font_main_title)
    draw.text(((card_w - (bbox[2] - bbox[0])) // 2, 132), title, font=font_main_title, fill=DARK_TEXT)

    box_y = 215
    box_h = 175
    draw.rounded_rectangle([80, box_y, card_w - 80, box_y + box_h], radius=20, fill=(255, 249, 245), outline=(240, 215, 205), width=2)

    date_text = "Dates: 12 May 2027 to 29 May 2027 (18 Days)"
    bbox = draw.textbbox((0, 0), date_text, font=font_event_sub)
    draw.text(((card_w - (bbox[2] - bbox[0])) // 2, box_y + 24), date_text, font=font_event_sub, fill=BRAND_RED)

    venue_text = "Venue: Piyushpani Parshvnath Jain Temple"
    bbox = draw.textbbox((0, 0), venue_text, font=font_venue)
    draw.text(((card_w - (bbox[2] - bbox[0])) // 2, box_y + 75), venue_text, font=font_venue, fill=(60, 60, 60))

    tagline = "A Summer Camp for Boys and Girls  |  Queries: 70453 55421"
    bbox = draw.textbbox((0, 0), tagline, font=font_sub)
    draw.text(((card_w - (bbox[2] - bbox[0])) // 2, box_y + 122), tagline, font=font_sub, fill=(120, 120, 120))

    qr_card_size = 800
    qr_resized = qr_img.resize((qr_card_size, qr_card_size), Image.Resampling.LANCZOS)
    qr_x = (card_w - qr_card_size) // 2
    qr_y = 430

    draw.rounded_rectangle([qr_x - 20, qr_y - 20, qr_x + qr_card_size + 20, qr_y + qr_card_size + 20], radius=24, fill=(255, 255, 255), outline=(230, 230, 230), width=2)
    card.paste(qr_resized, (qr_x, qr_y), mask=qr_resized)

    inst_text = "Scan QR with your phone camera to register online"
    bbox = draw.textbbox((0, 0), inst_text, font=font_desc)
    draw.text(((card_w - (bbox[2] - bbox[0])) // 2, 1300), inst_text, font=font_desc, fill=(90, 90, 90))

    bbox = draw.textbbox((0, 0), SHORT_URL, font=font_url)
    uw = bbox[2] - bbox[0]
    ux = (card_w - uw) // 2
    draw.rounded_rectangle([ux - 24, 1360, ux + uw + 24, 1415], radius=14, fill=BRAND_RED)
    draw.text((ux, 1372), SHORT_URL, font=font_url, fill=(255, 255, 255))

    footer_text = "I Love Jinshasan  •  Kusumit Updhan Registration"
    bbox = draw.textbbox((0, 0), footer_text, font=font_sub)
    draw.text(((card_w - (bbox[2] - bbox[0])) // 2, 1530), footer_text, font=font_sub, fill=(160, 160, 160))

    return card


def main():
    logo_img = Image.open(LOGO_PATH)
    os.makedirs("public/qr", exist_ok=True)

    qr_square = generate_square_qr(TARGET_URL, logo_img, output_size=1200)
    sq_path = "public/qr/qr-kusumit-updhan.png"
    qr_square.save(sq_path, "PNG")
    print(f"[OK] Square QR saved: {sq_path}")

    card = generate_display_card(qr_square)
    card_path = "public/qr/card-kusumit-updhan.png"
    card.save(card_path, "PNG")
    print(f"[OK] Display Card saved: {card_path}")

    try:
        import cv2
        detector = cv2.QRCodeDetector()
        val_sq, _, _ = detector.detectAndDecode(cv2.imread(sq_path))
        val_card, _, _ = detector.detectAndDecode(cv2.imread(card_path))
        print(f"Verified Square QR: {val_sq == TARGET_URL} ({val_sq})")
        print(f"Verified Display Card: {val_card == TARGET_URL} ({val_card})")
    except Exception as exc:
        print(f"OpenCV verification skipped: {exc}")


if __name__ == "__main__":
    main()
