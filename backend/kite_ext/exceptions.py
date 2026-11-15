"""
kite_ext/exceptions.py
Kite Connect exception hierarchy - Vaultra-owned copy for independence from
upstream kiteconnect package changes.
"""


class KiteException(Exception):
    """Base exception for all Kite Connect errors."""
    def __init__(self, message: str, code: int = 500):
        super().__init__(message)
        self.code = code
        self.message = message

    def __repr__(self) -> str:
        return f"{self.__class__.__name__}(code={self.code}, message={self.message!r})"


class GeneralException(KiteException):
    """Unclassified general error. Default code 500."""
    def __init__(self, message: str, code: int = 500):
        super().__init__(message, code)


class TokenException(KiteException):
    """Token / authentication error - session expired or invalid. Default code 403."""
    def __init__(self, message: str, code: int = 403):
        super().__init__(message, code)


class PermissionException(KiteException):
    """Permission denied. Default code 403."""
    def __init__(self, message: str, code: int = 403):
        super().__init__(message, code)


class OrderException(KiteException):
    """Order placement or manipulation error. Default code 500."""
    def __init__(self, message: str, code: int = 500):
        super().__init__(message, code)


class InputException(KiteException):
    """Invalid or missing input parameters. Default code 400."""
    def __init__(self, message: str, code: int = 400):
        super().__init__(message, code)


class DataException(KiteException):
    """Bad response from backend OMS. Default code 502."""
    def __init__(self, message: str, code: int = 502):
        super().__init__(message, code)


class NetworkException(KiteException):
    """Network issue between Kite and OMS. Default code 503."""
    def __init__(self, message: str, code: int = 503):
        super().__init__(message, code)


# Map Kite API error_type strings → exception classes
ERROR_MAP = {
    "GeneralException":   GeneralException,
    "TokenException":     TokenException,
    "PermissionException": PermissionException,
    "OrderException":     OrderException,
    "InputException":     InputException,
    "DataException":      DataException,
    "NetworkException":   NetworkException,
}


def from_error_type(error_type: str, message: str, code: int = 500) -> KiteException:
    """Instantiate the correct exception subclass from Kite's error_type string."""
    cls = ERROR_MAP.get(error_type, GeneralException)
    return cls(message, code)
