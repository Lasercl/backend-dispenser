const admin = require("firebase-admin");
require('dotenv').config({ path: '.env' });
// ======================
// INIT FIREBASE
// ======================
admin.initializeApp({
  credential: admin.credential.cert(require("./serviceAccountKey.json")),
  databaseURL: process.env.FB_DATABASE_URL
});

const rtdb = admin.database();
const firestore = admin.firestore();

console.log("🔥 Backend Node.js listening POWER only...");

// ======================
// LISTEN SETIAP DEVICE
// ======================
rtdb.ref("dispenser").on("child_added", (deviceSnap) => {
  const deviceId = deviceSnap.key;
  let isFirstLoad = true;

  console.log(`📡 Listen power: ${deviceId}`);

  rtdb
    .ref(`dispenser/${deviceId}/power`)
    .on("value", async (powerSnap) => {
      // ignore load pertama
      if (isFirstLoad) {
        isFirstLoad = false;
        return;
      }

      const power = powerSnap.val();
      if (typeof power !== "boolean") return;

      console.log(`⚡ Power changed: ${deviceId} → ${power}`);

      // ambil data dispenser lengkap
      const dispenserSnap = await rtdb
        .ref(`dispenser/${deviceId}`)
        .once("value");

      const dispenser = dispenserSnap.val();
      if (!dispenser) return;

      const now = Date.now();
      let timeUsed = 0;

      // ======================
      // POWER ON
      // ======================
      if (power === true) {
        await rtdb
          .ref(`dispenser/${deviceId}`)
          .update({ lastOnTimeStamp: now,timeStart:now});

        timeUsed = 0;
      }

      // ======================
      // POWER OFF
      // ======================
      if (power === false && dispenser.lastOnTimeStamp) {
        timeUsed = now - dispenser.lastOnTimeStamp;

        await rtdb
          .ref(`dispenser/${deviceId}`)
          .update({ lastOnTimeStamp: null , timeStart:now});
      }

      // ======================
      // SAVE HISTORY
      // ======================
      await firestore
        .collection("UserHistory")
        .doc(dispenser.userId)
        .collection("history")
        .add({
          deviceId: deviceId,
          deviceName: dispenser.deviceName || "",
          userId: dispenser.userId || "",
          power: power,
          timeNow: admin.firestore.Timestamp.fromMillis(now),
          timeUsed: timeUsed,

          bottleCount: dispenser.bottleCount || 0,
          currentBottle: dispenser.currentBottle || 0,

          volumeFilledA: dispenser.volumeFilledA || 0,
          volumeFilledB: dispenser.volumeFilledB || 0,

          waterLevelTankA: dispenser.waterLevelTankA || 0,
          waterLevelTankB: dispenser.waterLevelTankB || 0,

          liquidNameA: dispenser.liquidNameA || "",
          liquidNameB: dispenser.liquidNameB || ""
        });

      console.log("✅ History saved");
    });
});
