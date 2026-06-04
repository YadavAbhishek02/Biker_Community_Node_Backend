const jwt = require('jsonwebtoken');
require('dotenv').config();

const authMiddleware = (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({ 
                status: 'error',
                message: 'No token provided' 
            });
        }

        const token = authHeader.split(' ')[1];
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'SECRET_KEY');

        req.user = decoded;
        next();
    } catch (error) {
        return res.status(401).json({ 
            status: 'error',
            message: 'Invalid token' 
        });
    }
};

module.exports = authMiddleware;