

import logger from "../config/logger.js";

function errorHandler(error, req, res, next) {
  // If the response has already started, let Express handle the error.
  if (res.headersSent) {
    return next(error);
  }

  // Handle malformed JSON sent by the client.
  if (
    error instanceof SyntaxError &&
    error.status === 400 &&
    "body" in error
  ) {
    return res.status(400).json({
      success: false,
      error: {
        code: "INVALID_JSON",
        message: "Request body contains invalid JSON."
      }
    });
  }

  // Log internal details without exposing them to API clients.
  logger.error(
    {
      err: error,
      method: req.method,
      path: req.path
    },
    "Unhandled application error"
  );

  return res.status(500).json({
    success: false,
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "An unexpected error occurred."
    }
  });
}

export default errorHandler;

