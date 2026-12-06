import logger from "../config/logger.js";

function notFound(req, res) {
  logger.warn(
    {
      method: req.method,
      path: req.path
    },
    "Route not found"
  );

  return res.status(404).json({
    success: false,
    error: {
      code: "ROUTE_NOT_FOUND",
      message: `Route ${req.method} ${req.path} not found.`
    }
  });
}

export default notFound;