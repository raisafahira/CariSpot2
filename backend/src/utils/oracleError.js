function cleanMessage(error) {
  return (error.message || "").split("\n")[0].replace(/^ORA-\d+:\s*/, "");
}

export function sendDbError(error, res, next, notFoundMessage = "Data tidak ditemukan.") {
  switch (error.errorNum) {
    case 20001:
      return res.status(403).json({ success: false, message: cleanMessage(error) });
    case 20002:
      return res.status(429).json({ success: false, message: cleanMessage(error) });
    case 20003:
    case 20004:
      return res.status(409).json({ success: false, message: cleanMessage(error) });
    case 1403:
      return res.status(404).json({ success: false, message: notFoundMessage });
    case 1:
      return res.status(409).json({
        success: false,
        message: /UQ_ACTIVE_CHECKIN/i.test(error.message)
          ? "Kamu masih memiliki check-in aktif. Check-out dulu."
          : "Data sudah ada."
      });
    default:
      return next(error);
  }
}