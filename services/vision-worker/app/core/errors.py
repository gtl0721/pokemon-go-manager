class WorkerError(Exception):
    def __init__(self, code: str, message: str, *, retryable: bool) -> None:
        super().__init__(message)
        self.code = code
        self.safe_message = message[:500]
        self.retryable = retryable


class LeaseLostError(WorkerError):
    def __init__(self) -> None:
        super().__init__("worker_lease_lost", "Worker processing lease was lost", retryable=False)
