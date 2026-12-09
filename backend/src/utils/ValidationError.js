
class ValidationError extends Error {
  constructor(message, code = "INVALID_INPUT") {
    super(message);
    this.name = "ValidationError";
    this.code = code;
  }
}

export default ValidationError;
