const admin = require('firebase-admin');
const fs = require('fs');

const serviceAccountPath = './serviceAccountKey.json';
if (!fs.existsSync(serviceAccountPath)) {
  console.error('serviceAccountKey.json not found');
  process.exit(1);
}

admin.initializeApp({
  credential: admin.credential.cert(require(serviceAccountPath)),
});

const uid = "ez3EqsEW5LFwVCWFSvsF";

async function verifyAdmin() {
  const db = admin.firestore();
  
  // 1. Move from users to admins if necessary
  const userSnap = await db.collection("users").doc(uid).get();
  if (userSnap.exists) {
    const userData = userSnap.data();
    console.log("Found in users collection:", userData);
    
    // Copy to admins
    await db.collection("admins").doc(uid).set({
      ...userData,
      role: "admin",
      updatedAt: new Date().toISOString()
    });
    console.log("Copied to admins collection.");
    
    // Remove from users
    await db.collection("users").doc(uid).delete();
    console.log("Removed from users collection.");
  } else {
    console.log("Not found in users collection.");
  }
  
  // 2. Check if in admins
  const adminSnap = await db.collection("admins").doc(uid).get();
  if (adminSnap.exists) {
    console.log("Verified in admins collection:", adminSnap.data());
  } else {
    console.log("NOT found in admins collection! Creating basic profile...");
    
    // Fetch auth user to get email
    const authUser = await admin.auth().getUser(uid);
    
    await db.collection("admins").doc(uid).set({
      email: authUser.email,
      role: "admin",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      profileCompleted: true
    });
    console.log("Created basic admin profile.");
  }
  
  // 3. Ensure custom claim is set
  await admin.auth().setCustomUserClaims(uid, { admin: true });
  console.log("Custom auth claim set to admin: true.");
  
  process.exit(0);
}

verifyAdmin().catch(console.error);