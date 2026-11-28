import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";

export default {
  fetch: withSupabase({ auth: "user" }, async (req, ctx) => {
    if (req.method !== "POST") {
      return Response.json(
        { error: "Method not allowed." },
        { status: 405 }
      );
    }

    // Only delete the account belonging to the authenticated user.
    const userId = ctx.userClaims?.id;

    if (!userId) {
      return Response.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    const { error } =
      await ctx.supabaseAdmin.auth.admin.deleteUser(userId);

    if (error) {
      console.error(JSON.stringify({
        level: "error",
        function: "delete-account",
        event: "account_deletion_failed",
        timestamp: new Date().toISOString(),
        errorCode: error.code ?? "unknown",
      }));

      return Response.json(
        { error: "Unable to delete account. Please try again." },
        { status: 500 }
      );
    }

    return Response.json({
      success: true,
      message: "Account and associated records deleted.",
    });
  }),
};