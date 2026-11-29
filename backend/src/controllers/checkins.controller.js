import oracledb from "oracledb";
import { getConnection } from "../config/database.js";
import { sendDbError } from "../utils/oracleError.js";

export async function getCheckins(req, res, next) {
  let connection;

  try {
    connection = await getConnection();

    const result = await connection.execute(
      `SELECT
        ci.checkin_id AS "checkin_id",
        ci.user_id AS "user_id",
        ci.place_id AS "place_id",
        p.place_name AS "place_name",
        p.address AS "address",
        ci.checked_in_at AS "checked_in_at",
        ci.checked_out_at AS "checked_out_at"
       FROM CHECKINS ci
       JOIN PLACES p ON p.place_id = ci.place_id
       WHERE ci.user_id = :user_id
       ORDER BY ci.checked_in_at DESC`,
      { user_id: req.user.user_id }
    );

    return res.json({ success: true, checkins: result.rows });
  } catch (error) {
    next(error);
  } finally {
    if (connection) await connection.close();
  }
}

export async function createCheckin(req, res, next) {
  let connection;

  try {
    const placeId = Number(req.body.place_id);

    if (!Number.isInteger(placeId)) {
      return res.status(400).json({ success: false, message: "ID tempat wajib diisi." });
    }

    connection = await getConnection();

    const place = await connection.execute(
      `SELECT place_id FROM PLACES WHERE place_id = :place_id`,
      { place_id: placeId }
    );

    if (place.rows.length === 0) {
      return res.status(404).json({ success: false, message: "Tempat tidak ditemukan." });
    }

    // Check-in ganda ditolak oleh unique index uq_active_checkin
    const result = await connection.execute(
      `INSERT INTO CHECKINS (user_id, place_id)
       VALUES (:user_id, :place_id)
       RETURNING checkin_id INTO :checkin_id`,
      {
        user_id: req.user.user_id,
        place_id: placeId,
        checkin_id: { type: oracledb.NUMBER, dir: oracledb.BIND_OUT }
      }
    );

    await connection.commit();

    return res.status(201).json({
      success: true,
      message: "Check-in berhasil.",
      checkin_id: result.outBinds.checkin_id[0]
    });
  } catch (error) {
    if (connection) await connection.rollback();
    sendDbError(error, res, next);
  } finally {
    if (connection) await connection.close();
  }
}

export async function checkout(req, res, next) {
  let connection;

  try {
    const checkinId = Number(req.params.id);

    if (!Number.isInteger(checkinId)) {
      return res.status(400).json({ success: false, message: "ID check-in tidak valid." });
    }

    connection = await getConnection();

    // Durasi minimal dan pemberian poin dijaga procedure
    await connection.execute(
      `BEGIN sp_checkout(:user_id, :checkin_id); END;`,
      { user_id: req.user.user_id, checkin_id: checkinId }
    );

    await connection.commit();

    const point = await connection.execute(
      `SELECT TO_NUMBER(setting_value) AS "points"
       FROM SETTINGS
       WHERE setting_key = 'POINT_CHECKOUT'`
    );
    const pointsEarned = point.rows[0]?.points ?? 0;

    return res.json({
      success: true,
      message: `Check-out berhasil. +${pointsEarned} poin!`,
      points_earned: pointsEarned
    });
  } catch (error) {
    if (connection) await connection.rollback();
    sendDbError(error, res, next, "Check-in tidak ditemukan.");
  } finally {
    if (connection) await connection.close();
  }
}