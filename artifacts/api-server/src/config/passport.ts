import passport from "passport";
import { Strategy as GoogleStrategy } from "passport-google-oauth20";
import { User } from "../models/User";
import { v4 as uuidv4 } from "uuid";

const GOOGLE_CLIENT_ID = process.env["GOOGLE_CLIENT_ID"] || "";
const GOOGLE_CLIENT_SECRET = process.env["GOOGLE_CLIENT_SECRET"] || "";

passport.use(
    new GoogleStrategy(
    {
        clientID: GOOGLE_CLIENT_ID,
        clientSecret: GOOGLE_CLIENT_SECRET,
        callbackURL: "/api/auth/google/callback",
    },
    async (_accessToken, _refreshToken, profile, done) => {
        try {
            // 1. Already has a Google account — return directly
            let user = await User.findOne({ googleId: profile.id });
            if (user) return done(null, user);

            const email = profile.emails?.[0]?.value || `${profile.id}@google.user`;

            // 2. Email exists from manual register — link Google to it
            user = await User.findOne({ email });
            if (user) {
            await User.findByIdAndUpdate(user._id, {
            googleId: profile.id,
            authProvider: "google",
            avatar: user.avatar || profile.photos?.[0]?.value,
            });
            return done(null, user);
        }

        // 3. Brand new user — create with no password/keys yet
        // Keys will be generated client-side after first login
        const rawUsername = (profile.displayName || profile.id)
            .toLowerCase()
            .replace(/[^a-z0-9_]/g, "_")
            .slice(0, 25);

        // Make username unique if taken
        let username = rawUsername;
        const existing = await User.findOne({ username });
        if (existing) username = `${rawUsername}_${uuidv4().slice(0, 4)}`;

        user = await User.create({
            googleId: profile.id,
            authProvider: "google",
            email,
            username,
            displayName: profile.displayName || username,
            avatar: profile.photos?.[0]?.value,
          isVerified: true, // Google already verified their email
          // passwordHash, publicKey, encryptedPrivateKey, keyIv
          // will be set after client generates E2EE keys
        });

        return done(null, user);
        } catch (err) {
        return done(err as Error);
        }
    }
    )
);

export default passport;