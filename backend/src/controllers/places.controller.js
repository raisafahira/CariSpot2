import { getConnection } from "../config/database.js";

export async function getPlaces(req, res, next) {
  let connection;

  try {
    connection = await getConnection();

    // Status diambil dari view v_kondisi_terkini (kuorum 2 pelapor sudah dijaga view)
    const result = await connection.execute(
      `SELECT
        p.place_id AS "place_id",
        p.category_id AS "category_id",
        c.category_name AS "category_name",
        p.place_name AS "place_name",
        p.address AS "address",
        p.description AS "description",
        p.latitude AS "latitude",
        p.longitude AS "longitude",
        (
          SELECT COUNT(DISTINCT r.user_id)
          FROM CONDITION_REPORTS r
          WHERE r.place_id = p.place_id
          AND r.created_at >= SYSTIMESTAMP - NUMTODSINTERVAL(
            (SELECT TO_NUMBER(setting_value) FROM SETTINGS
             WHERE setting_key = 'REPORT_TTL_MINUTES'),
            'MINUTE'
          )
        ) AS "report_count",
        k.crowd_level AS "crowd_level",
        k.socket_available AS "socket_available",
        k.wifi_speed AS "wifi_speed",
        k.average_wifi_mbps AS "wifi_mbps"
       FROM PLACES p
       LEFT JOIN CATEGORIES c ON c.category_id = p.category_id
       LEFT JOIN v_kondisi_terkini k ON k.place_id = p.place_id
       ORDER BY p.place_name`
    );

    return res.json({ success: true, places: result.rows });
  } catch (error) {
    next(error);
  } finally {
    if (connection) await connection.close();
  }
}

export async function getAvailablePlaces(req, res, next) {
  let connection;

  try {
    connection = await getConnection();

    // Filter "sepi dan ada colokan" memakai view v_tempat_tersedia
    const result = await connection.execute(
      `SELECT
        p.place_id AS "place_id",
        p.place_name AS "place_name",
        p.address AS "address",
        p.description AS "description",
        p.latitude AS "latitude",
        p.longitude AS "longitude",
        c.category_name AS "category_name",
        v.crowd_level AS "crowd_level",
        v.socket_available AS "socket_available",
        v.wifi_speed AS "wifi_speed",
        v.average_wifi_mbps AS "wifi_mbps",
        v.jumlah_pelapor AS "report_count"
       FROM v_tempat_tersedia v
       JOIN PLACES p ON p.place_id = v.place_id
       LEFT JOIN CATEGORIES c ON c.category_id = p.category_id
       ORDER BY p.place_name`
    );

    return res.json({ success: true, places: result.rows });
  } catch (error) {
    next(error);
  } finally {
    if (connection) await connection.close();
  }
}