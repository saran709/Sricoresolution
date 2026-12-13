import { verifyPaymentHandler } from "../../src/server/apiHandlers.js";
import { withServerlessGuard } from "../../src/server/apiMiddleware.js";

export default withServerlessGuard(
  ["POST"],
  { keyPrefix: "payments", windowMs: 60_000, maxRequests: 30 },
  verifyPaymentHandler
);
