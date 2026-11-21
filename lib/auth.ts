import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";

class DashboardCredentialsError extends CredentialsSignin {
  constructor(code = "invalid_credentials") {
    super();
    this.code = code;
  }
}

function mapAuthErrorCode(message?: string) {
  switch (message) {
    case "User not found":
      return "user_not_found";
    case "Wrong password":
      return "wrong_password";
    case "Email not verified":
      return "email_not_verified";
    case "Account is blocked":
      return "account_blocked";
    case "Valid fresh second factor required":
    case "Second factor already used":
      return "second_factor_required";
    default:
      return "invalid_credentials";
  }
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    Credentials({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
        mfaCode: { label: "Authenticator code", type: "text" },
      },
      async authorize(credentials) {
        const email = String(credentials?.email ?? "").trim();
        const password = String(credentials?.password ?? "");

        if (!email || !password) {
          throw new DashboardCredentialsError("missing_credentials");
        }

        try {
          const res = await fetch(
            `${process.env.NEXT_PUBLIC_BASE_URL}/auth/login`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                email,
                password,
                mfaCode: String(credentials?.mfaCode ?? "").trim(),
              }),
              signal: AbortSignal.timeout(15_000),
            },
          );

          const data = await res.json().catch(() => null);

          if (!res.ok || !data?.success || !data?.data) {
            throw new DashboardCredentialsError(
              mapAuthErrorCode(data?.message),
            );
          }

          const role = data.data.role;

          const membershipsResponse = await fetch(
            process.env.NEXT_PUBLIC_BASE_URL + "/front-desk/memberships",
            {
              headers: { Authorization: "Bearer " + data.data.accessToken },
              signal: AbortSignal.timeout(15000),
            },
          );
          const memberships = await membershipsResponse.json();
          if (!membershipsResponse.ok || !memberships.data?.length)
            throw new DashboardCredentialsError("role_not_allowed");

          return {
            id: data.data._id,
            _id: data.data._id,
            email: data.data.email,
            role,
            name: data.data.name,
            profileImage: data.data.profileImage,
            accessToken: data.data.accessToken,
            refreshToken: data.data.refreshToken,
          };
        } catch (error) {
          if (error instanceof CredentialsSignin) {
            throw error;
          }

          throw new DashboardCredentialsError("auth_service_unavailable");
        }
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token._id = user.id;
        token.name = user.name;
        token.email = user.email;
        token.role = user.role;
        token.profileImage = user.profileImage;
        token.accessToken = user.accessToken;
        token.refreshToken = user.refreshToken;
      }
      return token;
    },
    async session({ session, token }) {
      session.user._id = token._id as string;
      session.user.name = token.name as string;
      session.user.email = token.email as string;
      session.user.role = token.role as string;
      session.user.profileImage = token.profileImage as {
        public_id?: string;
        url?: string;
      };
      session.accessToken = token.accessToken as string;
      session.refreshToken = token.refreshToken as string;
      return session;
    },
  },
  events: {
    async signOut(message) {
      const token = "token" in message ? message.token?.accessToken : undefined;
      if (!token) return;
      try {
        await fetch(`${process.env.NEXT_PUBLIC_BASE_URL}/auth/logout`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(5_000),
        });
      } catch {
        // Local sign-out must still finish if the API is unavailable.
      }
    },
  },
  pages: {
    signIn: "/login",
    error: "/login",
  },
  session: {
    strategy: "jwt",
    maxAge: 24 * 60 * 60,
  },
  trustHost: true,
  secret: process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET,
});
