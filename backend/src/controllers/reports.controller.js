import oracledb from "oracledb";
import { getConnection } from "../config/database.js";
import { sendDbError } from "../utils/oracleError.js";

export async function createReport(req, res, next) {
  let connection;

  try {
    const { place_id, crowd_level, socket_available, wifi_speed, wifi_mbps } = req.body;
    const placeId = Number(place_id);

    if (!Number.isInteger(placeId) || !crowd_level || !socket_available || !wifi_speed) {
      return res.status(400).json({
        success: false,
        message: "Semua informasi laporan wajib diisi."
      });
    }

    if (!["SEPI", "SEDANG", "RAMAI"].includes(crowd_level)) {
      return res.status(400).json({ success: false, message: "Tingkat keramaian tidak valid." });
    }

    if (!["Y", "N"].includes(socket_available)) {
      return res.status(400).json({
        success: false,
        message: "Informasi ketersediaan stop kontak tidak valid."
      });
    }

    if (!["LAMBAT", "SEDANG", "CEPAT"].includes(wifi_speed)) {
      return res.status(400).json({ success: false, message: "Kategori kecepatan WiFi tidak valid." });
    }

    const mbps =
      wifi_mbps === undefined || wifi_mbps === null || wifi_mbps === ""
        ? null
        : Number(wifi_mbps);

    if (mbps !== null && (!Number.isFinite(mbps) || mbps < 0)) {
      return res.status(400).json({
        success: false,
        message: "Kecepatan WiFi harus berupa angka positif."
      });
    }

    connection = await getConnection();

    // Aturan check-in aktif, interval laporan, dan pemberian poin dijaga procedure
    await connection.execute(
      `BEGIN
         sp_laporkan_kondisi(
           :user_id, :place_id, :crowd_level,
           :socket_available, :wifi_speed, :wifi_mbps
         );
       END;`,
      {
        user_id: req.user.user_id,
        place_id: placeId,
        crowd_level,
        socket_available,
        wifi_speed,
        wifi_mbps: { val: mbps, type: oracledb.NUMBER }
      }
    );

    await connection.commit();

    const point = await connection.execute(
      `SELECT TO_NUMBER(setting_value) AS "points"
       FROM SETTINGS
       WHERE setting_key = 'POINT_REPORT'`
    );

    const count = await connection.execute(
      `SELECT COUNT(DISTINCT user_id) AS "reporter_count"
       FROM CONDITION_REPORTS
       WHERE place_id = :place_id
       AND created_at >= SYSTIMESTAMP - NUMTODSINTERVAL(
         (SELECT TO_NUMBER(setting_value) FROM SETTINGS
          WHERE setting_key = 'REPORT_TTL_MINUTES'),
         'MINUTE'
       )`,
      { place_id: placeId }
    );

    const pointsEarned = point.rows[0]?.points ?? 0;
    const reporterCount = count.rows[0]?.reporter_count ?? 0;

    return res.status(201).json({
      success: true,
      message: `Laporan berhasil dikirim. +${pointsEarned} poin!`,
      points_earned: pointsEarned,
      reporter_count: reporterCount,
      condition_verified: reporterCount >= 2
    });
  } catch (error) {
    if (connection) await connection.rollback();
    sendDbError(error, res, next, "Kamu harus check-in aktif di tempat ini untuk melapor.");
  } finally {
    if (connection) await connection.close();
  }
}

export async function getConditions(req, res, next) {
  let connection;

  try {
    connection = await getConnection();

    const result = await connection.execute(
      `SELECT
        k.place_id AS "place_id",
        k.place_name AS "place_name",
        k.address AS "address",
        k.crowd_level AS "crowd_level",
        k.socket_available AS "socket_available",
        k.wifi_speed AS "wifi_speed",
        k.average_wifi_mbps AS "wifi_mbps",
        k.jumlah_pelapor AS "report_count"
       FROM v_kondisi_terkini k
       ORDER BY k.place_name`
    );

    return res.json({ success: true, conditions: result.rows });
  } catch (error) {
    next(error);
  } finally {
    if (connection) await connection.close();
  }
}