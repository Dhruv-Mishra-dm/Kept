/** Builds the phone app and puts it where the computer hands it out: data/kept.apk. Run with: npm run phone */
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const here = import.meta.dirname;
const data = path.join(here, "../data");
const android = path.join(here, "android");
const java = process.env.JAVA_HOME ?? "C:/Program Files/Android/Android Studio/jbr";
const sdk = process.env.ANDROID_HOME ?? path.join(process.env.LOCALAPPDATA ?? "", "Android/Sdk");
if (!existsSync(java) || !existsSync(sdk)) throw new Error("Building the phone app needs Android Studio. Get it from developer.android.com/studio and open it once.");
const run = (file, args, cwd = here) => execFileSync(file, args, { cwd, stdio: "inherit", env: { ...process.env, JAVA_HOME: java, ANDROID_HOME: sdk } });

// Android only accepts an update that was signed with the same key as the app it replaces.
const key = path.join(data, "phone-signing.jks");
if (!existsSync(key)) {
  mkdirSync(data, { recursive: true });
  const password = randomBytes(24).toString("hex");
  execFileSync(path.join(java, "bin/keytool"), ["-genkeypair", "-keystore", key, "-alias", "kept", "-keyalg", "RSA", "-keysize", "3072", "-validity", "20000", "-dname", "CN=Kept", "-storepass:env", "KEPT_KEY", "-keypass:env", "KEPT_KEY"], { env: { ...process.env, KEPT_KEY: password }, stdio: "inherit" });
  writeFileSync(path.join(data, "phone-signing.properties"), `password=${password}\n`);
  console.log("Made a signing key: data/phone-signing.jks and data/phone-signing.properties. Keep a copy of both.");
}

run(process.execPath, ["node_modules/vite/bin/vite.js", "build", "--logLevel", "warn"]);
// Not "copy": that leaves out the list of plugins, and without it the app cannot hear the Connect button or Android's Back.
run(process.execPath, ["node_modules/@capacitor/cli/bin/capacitor", "sync", "android"]);
run(path.join(java, "bin/java"), ["-classpath", "gradle/wrapper/gradle-wrapper.jar", "org.gradle.wrapper.GradleWrapperMain", "assembleRelease", "-q", "--console=plain"], android);
copyFileSync(path.join(android, "app/build/outputs/apk/release/app-release.apk"), path.join(data, "kept.apk"));
console.log("Done: data/kept.apk");
