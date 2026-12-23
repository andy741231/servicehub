import jwt from 'jsonwebtoken';

export const verifyToken = (req, res, next) => {
  const token = req.cookies.token;
  
  if (!token) {
    return res.status(401).json({ error: 'Access denied. No token provided.' });
  }

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Token expired.', expired: true });
    }
    return res.status(400).json({ error: 'Invalid token.' });
  }

  // Church members have their own sign-in for the directory, signed with the
  // same secret (middleware/directoryAuth.js). It names a member, not a Hub
  // user, and must never open the Hub.
  if (decoded.kind || typeof decoded.id !== 'string' || !decoded.id) {
    return res.status(401).json({ error: 'Please sign in.' });
  }
  req.user = decoded;
  next();
};
