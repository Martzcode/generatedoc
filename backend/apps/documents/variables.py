import re
from datetime import datetime
from decimal import Decimal, InvalidOperation

VARIABLE_PATTERN = re.compile(r"\{\{\s*([A-Za-z_][A-Za-z0-9_]*)\s*\}\}")
DATE_NAME_PATTERN = re.compile(r"(^|_)date(_|$)", re.IGNORECASE)
AMOUNT_NAME_PATTERN = re.compile(r"(^|_)(montant|prix|somme|total|amount)(_|$)", re.IGNORECASE)
AMOUNT_PATTERN = re.compile(r"^-?\d+([.,]\d{1,2})?$")
DATE_FORMATS = ("%Y-%m-%d", "%d/%m/%Y")


def extract_variables(content):
    """Noms de variables sans doublon, ordre d'apparition."""
    return list(dict.fromkeys(VARIABLE_PATTERN.findall(content or "")))


def render_content(content, values):
    """Remplace {{ variable }} par sa valeur."""
    return VARIABLE_PATTERN.sub(lambda match: str(values[match.group(1)]), content)


def is_date_variable(name):
    """Variable date selon le nom (ex: date, date_echeance...)."""
    return bool(DATE_NAME_PATTERN.search(name))


def is_amount_variable(name):
    """Pareil pour les montants."""
    return bool(AMOUNT_NAME_PATTERN.search(name))


def parse_date(value):
    for date_format in DATE_FORMATS:
        try:
            return datetime.strptime(value, date_format).date()
        except ValueError:
            continue
    return None


def parse_amount(value):
    compact = re.sub(r"[\s  ]", "", value)
    if not AMOUNT_PATTERN.match(compact):
        return None
    try:
        return Decimal(compact.replace(",", "."))
    except InvalidOperation:
        return None


def format_date(value):
    """Date en JJ/MM/AAAA."""
    return value.strftime("%d/%m/%Y")


def format_amount(value):
    """Montant format français (15 000,50)."""
    return f"{value:,.2f}".replace(",", " ").replace(".", ",")
