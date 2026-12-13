import { healthHandler } from "../src/server/apiHandlers.js";
import { withServerlessGuard } from "../src/server/apiMiddleware.js";

export default withServerlessGuard(["GET"], null, healthHandler);
