#!/usr/bin/env node
/**
 * Prints a new private key for signing single sign-on ID tokens (ES256, EC P-256, JWK format).
 * Paste the one line it prints into the API's private SSO_SIGNING_PRIVATE_JWK setting.
 *
 * It is a secret: do not commit it, put it in a website (NUXT_*) setting, or share it in chat.
 * Nothing is written to disk and nothing is sent anywhere.
 * Replacing the key is safe at any time: ID tokens live five minutes and sessions do not depend on it.
 */
import { generateKeyPairSync } from "node:crypto";

const { privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
console.log(JSON.stringify(privateKey.export({ format: "jwk" })));
