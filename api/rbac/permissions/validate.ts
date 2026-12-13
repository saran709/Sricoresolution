import { validatePermissionMutationHandler } from "../../../src/server/rbacHandlers.js";
import { withServerlessGuard } from "../../../src/server/apiMiddleware.js";

export default withServerlessGuard(
  ["POST"],
  { keyPrefix: "rbac", windowMs: 60_000, maxRequests: 120 },
  validatePermissionMutationHandler
);
