from api import public_error

class ProviderError(Exception):
    def __init__(self, status_code):
        super().__init__("Error in organization `org_secret123`")
        self.status_code = status_code

def test_public_error_hides_provider_detail():
    for status in (413, 429, 500):
        assert "org_" not in public_error(ProviderError(status))
    assert "org_" not in public_error(ValueError("org_secret123"))

def test_public_error_says_what_to_do():
    assert "too large" in public_error(ProviderError(413))
    assert "Try again later" in public_error(ProviderError(429))
