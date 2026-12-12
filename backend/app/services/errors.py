"""Domain errors.

Services raise these instead of `HTTPException`, so the booking rules stay
testable without a web layer. `app.main` installs handlers that turn each one
into the HTTP status the API contract promises.
"""


class DomainError(Exception):
    """Base class for an error with a defined HTTP meaning."""

    status_code: int = 400
    error_code: str = "domain_error"

    def __init__(self, detail: str, **context: object) -> None:
        super().__init__(detail)
        self.detail = detail
        self.context = context


class NotFoundError(DomainError):
    """The referenced record does not exist."""

    status_code = 404
    error_code = "not_found"


class ValidationError(DomainError):
    """The request is well-formed but the values are not acceptable.

    Used for business rules that are not about contention: a check-out before
    the check-in, booking a room that is out of service, an illegal status
    transition.
    """

    status_code = 422
    error_code = "validation_error"


class ConflictError(DomainError):
    """The request clashes with existing data.

    Chiefly a double booking: the room is already held for those dates by a
    confirmed or checked-in reservation. The API contract (GUIDE.md §9) says
    this is an HTTP 409.
    """

    status_code = 409
    error_code = "conflict"
