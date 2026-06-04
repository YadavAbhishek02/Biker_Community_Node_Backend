const pool = require('../models/db');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');
const catchAsync = require('../utils/catchAsync');

const signToken = (id, role) => {
    return jwt.sign({ id, role }, process.env.JWT_SECRET, {
        expiresIn: process.env.JWT_EXPIRES_IN || '90d'
    });
};

const formatUser = (user) => {
    return {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        bikeModel: user.bike_model,
        profileImageUrl: user.profile_image_url
    };
};

exports.registerUser = catchAsync(async (req, res) => {
    const { name, email, password, bikeModel } = req.body;
    const hashedPassword = await bcrypt.hash(password, 12);

    const newUser = await pool.query(
        "INSERT INTO users (name, email, password, bike_model) VALUES ($1, $2, $3, $4) RETURNING *",
        [name, email, hashedPassword, bikeModel]
    );

    const token = signToken(newUser.rows[0].id, newUser.rows[0].role);

    res.status(201).json({
        status: 'success',
        token,
        data: { user: formatUser(newUser.rows[0]) }
    });
});

exports.loginUser = catchAsync(async (req, res) => {
    const { email, password } = req.body;

    if (!email || !password) {
        return res.status(400).json({ error: "Please provide email and password" });
    }

    const userResult = await pool.query("SELECT * FROM users WHERE email = $1", [email]);
    const user = userResult.rows[0];

    if (!user || !(await bcrypt.compare(password, user.password))) {
        return res.status(401).json({ error: "Incorrect email or password" });
    }

    const token = signToken(user.id, user.role);

    res.json({
        status: 'success',
        token,
        data: { user: formatUser(user) }
    });
});

exports.getProfile = catchAsync(async (req, res) => {
    const userResult = await pool.query("SELECT * FROM users WHERE id = $1", [req.user.id]);
    res.json({
        status: 'success',
        data: { user: formatUser(userResult.rows[0]) }
    });
});

exports.updateProfile = catchAsync(async (req, res) => {
    const { name, bikeModel } = req.body;
    
    const result = await pool.query(
        "UPDATE users SET name = COALESCE($1, name), bike_model = COALESCE($2, bike_model) WHERE id = $3 RETURNING *",
        [name, bikeModel, req.user.id]
    );

    res.json({
        status: 'success',
        data: { user: formatUser(result.rows[0]) }
    });
});

exports.updateFcmToken = catchAsync(async (req, res) => {
    const { fcmToken } = req.body;

    if (!fcmToken) {
        return res.status(400).json({ error: "Please provide FCM token" });
    }

    await pool.query(
        "UPDATE users SET fcm_token = $1 WHERE id = $2",
        [fcmToken, req.user.id]
    );

    res.json({
        status: 'success',
        message: 'FCM token updated successfully'
    });
});