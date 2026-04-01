// Usage:
//   node scripts/cleanup-pending-users.js --help
//   node scripts/cleanup-pending-users.js           (dry-run)
//   node scripts/cleanup-pending-users.js --apply   (actually deletes)
//
// Requirements:
// - Place service account JSON at ./serviceAccountKey.json
// - Install firebase-admin: npm i -D firebase-admin

const fs = require("fs");
const path = require("path");

const args = new Set(process.argv.slice(2));
const showHelp = args.has("--help") || args.has("-h");
const applyDeletes = args.has("--apply");

if (showHelp) {
  console.log("\nCleanup stale pending users\n");
  console.log("Commands:");
  console.log("  node scripts/cleanup-pending-users.js");
  console.log("    -> dry-run only (no deletes)\n");
  console.log("  node scripts/cleanup-pending-users.js --apply");
  console.log("    -> delete stale pendingUsers docs\n");
  process.exit(0);
}

const serviceAccountPath = path.resolve(process.cwd(), "serviceAccountKey.json");
if (!fs.existsSync(serviceAccountPath)) {
  console.error("serviceAccountKey.json not found at project root.");
  console.error("Download from Firebase Console and place it at: ./serviceAccountKey.json");
  process.exit(1);
}

let admin;
try {
  admin = require("firebase-admin");
} catch (error) {
  console.error("Missing dependency: firebase-admin");
  console.error("Run: npm i -D firebase-admin");
  process.exit(1);
}

admin.initializeApp({
  credential: admin.credential.cert(require(serviceAccountPath)),
});

async function run() {
  const db = admin.firestore();

  const [usersSnap, pendingSnap] = await Promise.all([
    db.collection("users").get(),
    db.collection("pendingUsers").get(),
  ]);

  const userIds = new Set(usersSnap.docs.map((d) => d.id));
  const userEmails = new Set(
    usersSnap.docs
      .map((d) => (d.data()?.email || "").toString().toLowerCase().trim())
      .filter(Boolean),
  );

  const staleDocs = [];

  for (const docSnap of pendingSnap.docs) {
    const data = docSnap.data() || {};
    const pendingId = docSnap.id;
    const pendingEmail = (data.email || "").toString().toLowerCase().trim();

    const isMarkedVerified = data.verified === true;
    const existsAsUserById = userIds.has(pendingId);
    const existsAsUserByEmail = pendingEmail && userEmails.has(pendingEmail);

    if (isMarkedVerified || existsAsUserById || existsAsUserByEmail) {
      staleDocs.push({
        id: pendingId,
        email: pendingEmail || "-",
        verified: isMarkedVerified,
        byId: existsAsUserById,
        byEmail: existsAsUserByEmail,
      });
    }
  }

  console.log(`users count: ${usersSnap.size}`);
  console.log(`pendingUsers count: ${pendingSnap.size}`);
  console.log(`stale pendingUsers found: ${staleDocs.length}`);

  if (!staleDocs.length) {
    console.log("No stale pendingUsers documents found.");
    return;
  }

  console.log("\nStale docs preview (first 20):");
  staleDocs.slice(0, 20).forEach((item, idx) => {
    console.log(
      `${idx + 1}. id=${item.id} email=${item.email} verified=${item.verified} byId=${item.byId} byEmail=${item.byEmail}`,
    );
  });

  if (!applyDeletes) {
    console.log("\nDry-run only. Re-run with --apply to delete these docs.");
    return;
  }

  const batchSize = 400;
  let deleted = 0;

  for (let i = 0; i < staleDocs.length; i += batchSize) {
    const chunk = staleDocs.slice(i, i + batchSize);
    const batch = db.batch();

    for (const item of chunk) {
      batch.delete(db.collection("pendingUsers").doc(item.id));
    }

    await batch.commit();
    deleted += chunk.length;
    console.log(`Deleted ${deleted}/${staleDocs.length}`);
  }

  console.log(`\nDone. Deleted ${deleted} stale pendingUsers documents.`);
}

run()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("Cleanup failed:", error);
    process.exit(1);
  });
