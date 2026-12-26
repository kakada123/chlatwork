import { requestAuthenticatedApi } from "../../../utils/auth";

export default defineEventHandler((event) => requestAuthenticatedApi(event, "/auth/sessions"));
