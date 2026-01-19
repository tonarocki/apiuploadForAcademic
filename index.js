require('dotenv').config();
const express = require('express');
const app = express();
const bodyParser = require('body-parser');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const { fromBuffer } = require('file-type');
const { Sequelize, DataTypes } = require('sequelize');
const sharp = require('sharp');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { v4: uuidv4 } = require('uuid');

// ===========================================
// Security Configuration
// ===========================================

// Valid API keys from environment
const API_KEYS = (process.env.API_KEYS || '').split(',').filter(k => k.trim());
const MAX_FILE_SIZE = (parseInt(process.env.MAX_FILE_SIZE_MB) || 50) * 1024 * 1024;
const ALLOWED_MIMETYPES = (process.env.ALLOWED_MIMETYPES || 'image/jpeg,image/png,application/pdf').split(',');

// API Key Authentication Middleware
const authenticateApiKey = (req, res, next) => {
    const apiKey = req.headers['x-api-key'];

    if (!apiKey) {
        return res.status(401).json({
            error_code: 'UNAUTHORIZED',
            err_desc: 'API key is required. Provide it in x-api-key header.'
        });
    }

    if (!API_KEYS.includes(apiKey)) {
        return res.status(403).json({
            error_code: 'FORBIDDEN',
            err_desc: 'Invalid API key'
        });
    }

    next();
};

// Rate limiting
const uploadLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100, // limit each IP to 100 requests per windowMs
    message: {
        error_code: 'TOO_MANY_REQUESTS',
        err_desc: 'Too many upload requests, please try again later.'
    }
});

const deleteLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 50,
    message: {
        error_code: 'TOO_MANY_REQUESTS',
        err_desc: 'Too many delete requests, please try again later.'
    }
});

// ===========================================
// Database Configuration
// ===========================================

const sampleDb = new Sequelize(
    process.env.DB_NAME || 'uploadacademic',
    process.env.DB_USER || 'root',
    process.env.DB_PASSWORD || '',
    {
        dialect: 'mysql',
        host: process.env.DB_HOST || 'localhost',
        port: process.env.DB_PORT || 3306,
        logging: false,
        pool: {
            max: 5,
            min: 0,
            acquire: 30000,
            idle: 10000
        }
    }
);

// Define the Fileupload model
const Fileupload = sampleDb.define('fileupload', {
    file_id: {
        type: DataTypes.STRING(100),
        primaryKey: true
    },
    mimetype: DataTypes.STRING(100),
    originalname: DataTypes.STRING(255),
    url: DataTypes.STRING(500),
    truepath: DataTypes.STRING(500),
    size: DataTypes.BIGINT,
    fromapp: DataTypes.STRING(50),
    citizen_id: DataTypes.STRING(50),
    datesave: {
        type: DataTypes.DATE,
        defaultValue: DataTypes.NOW
    },
    status_id: {
        type: DataTypes.INTEGER,
        defaultValue: 1
    }
}, {
    tableName: 'fileupload',
    freezeTableName: true,
    timestamps: false
});

// ===========================================
// Express Middleware
// ===========================================

// Security headers
app.use(helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" }
}));

// CORS
app.use(function (req, res, next) {
    res.setHeader("Access-Control-Allow-Methods", "POST, PUT, OPTIONS, DELETE, GET");
    res.header("Access-Control-Allow-Origin", "*");
    res.header("Access-Control-Allow-Headers", "Origin, X-Requested-With, X-Forwarded-For, Content-Type, Accept, Authorization, x-api-key, fromm, fromapp, cizid");
    res.header("Access-Control-Allow-Credentials", true);
    if (req.method === 'OPTIONS') {
        return res.sendStatus(200);
    }
    next();
});

// Body parser with limits
app.use(bodyParser.json({ limit: "100mb" }));
app.use(bodyParser.urlencoded({ limit: "100mb", extended: true, parameterLimit: 50000 }));

// ===========================================
// File Upload Configuration
// ===========================================

// File filter for security
const fileFilter = (req, file, cb) => {
    if (ALLOWED_MIMETYPES.includes(file.mimetype)) {
        cb(null, true);
    } else {
        cb(new Error(`File type ${file.mimetype} is not allowed. Allowed types: ${ALLOWED_MIMETYPES.join(', ')}`), false);
    }
};

// Multer storage configuration
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        const frombody = req.body.fromapp || "default";
        const cizid = req.body.cizid || "anonymous";

        // Sanitize folder names
        const safeFolderName = (name) => name.replace(/[^a-zA-Z0-9_-]/g, '_');
        const safeFrombody = safeFolderName(frombody);
        const safeCizid = safeFolderName(cizid);

        const pathupload = './uploads';
        const fullPath = path.join(pathupload, safeFrombody, safeCizid);

        fs.mkdirSync(fullPath, { recursive: true });
        cb(null, fullPath + '/');
    },
    filename: function (req, file, cb) {
        const uniqueId = uuidv4();
        const ext = path.extname(file.originalname).toLowerCase();
        cb(null, `${uniqueId}${ext}`);
    }
});

const upload = multer({
    storage: storage,
    limits: { fileSize: MAX_FILE_SIZE },
    fileFilter: fileFilter
}).any();

// ===========================================
// Image Processing
// ===========================================

const MAX_WIDTH = 3840;  // 4K
const MAX_HEIGHT = 2160;
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/tiff'];

async function resizeImageIfNeeded(filePath, mimetype) {
    if (!IMAGE_TYPES.includes(mimetype)) {
        return fs.statSync(filePath).size;
    }

    try {
        const metadata = await sharp(filePath).metadata();
        console.log(`Original size: ${metadata.width}x${metadata.height}`);

        if (metadata.width > MAX_WIDTH || metadata.height > MAX_HEIGHT) {
            console.log(`Resizing to max ${MAX_WIDTH}x${MAX_HEIGHT}`);
            const resizedBuffer = await sharp(filePath)
                .resize(MAX_WIDTH, MAX_HEIGHT, {
                    fit: 'inside',
                    withoutEnlargement: true
                })
                .toBuffer();

            fs.writeFileSync(filePath, resizedBuffer);

            const newMetadata = await sharp(filePath).metadata();
            console.log(`Resized to: ${newMetadata.width}x${newMetadata.height}`);

            return resizedBuffer.length;
        }

        return fs.statSync(filePath).size;
    } catch (err) {
        console.error('Resize error:', err);
        return fs.statSync(filePath).size;
    }
}

// ===========================================
// API Routes
// ===========================================

// Health check (no auth required)
app.get('/', (req, res) => {
    res.status(200).json({
        status: 'ok',
        message: 'Upload API is running',
        version: '2.0.0'
    });
});

// Upload file (multipart/form-data)
app.post('/upload', authenticateApiKey, uploadLimiter, (req, res) => {
    upload(req, res, async (err) => {
        if (err instanceof multer.MulterError) {
            if (err.code === 'LIMIT_FILE_SIZE') {
                return res.status(413).json({
                    error_code: 'FILE_TOO_LARGE',
                    err_desc: `File size exceeds limit of ${MAX_FILE_SIZE / 1024 / 1024}MB`
                });
            }
            return res.status(400).json({
                error_code: 'UPLOAD_ERROR',
                err_desc: err.message
            });
        } else if (err) {
            return res.status(400).json({
                error_code: 'UPLOAD_ERROR',
                err_desc: err.message
            });
        }

        if (!req.files || req.files.length === 0) {
            return res.status(400).json({
                error_code: 'NO_FILE',
                err_desc: 'No file uploaded'
            });
        }

        const frombody = req.body.fromapp || "default";
        const cizid = req.body.cizid || "anonymous";
        const responseData = [];

        for (const file of req.files) {
            try {
                const fileSize = await resizeImageIfNeeded(file.path, file.mimetype);

                await Fileupload.create({
                    file_id: file.filename,
                    mimetype: file.mimetype,
                    originalname: file.originalname,
                    url: `${process.env.API_DOMAIN}/download/${frombody}/${file.filename}`,
                    truepath: file.path,
                    size: fileSize,
                    fromapp: frombody,
                    citizen_id: cizid
                });

                console.log(`Uploaded: ${file.originalname} -> ${file.filename}`);

                responseData.push({
                    file_id: file.filename,
                    mimetype: file.mimetype,
                    originalname: file.originalname,
                    url: `${process.env.API_DOMAIN}/download/${frombody}/${file.filename}`,
                    size: fileSize,
                    fromapp: frombody,
                    citizen_id: cizid
                });
            } catch (dbErr) {
                console.error('DB error:', dbErr);
                // Clean up uploaded file on DB error
                if (fs.existsSync(file.path)) {
                    fs.unlinkSync(file.path);
                }
            }
        }

        res.status(200).json({
            success: true,
            data: responseData
        });
    });
});

// Upload base64 image
app.post('/upload/image', authenticateApiKey, uploadLimiter, async (req, res) => {
    try {
        const { base64image, fromapp, cizid } = req.body;

        if (!base64image) {
            return res.status(400).json({
                error_code: 'NO_IMAGE',
                err_desc: 'base64image is required'
            });
        }

        const matches = base64image.match(/^data:([A-Za-z-+/]+);base64,(.+)$/);
        if (!matches || matches.length !== 3) {
            return res.status(400).json({
                error_code: 'INVALID_FORMAT',
                err_desc: 'Invalid base64 image format'
            });
        }

        let imageBuffer = Buffer.from(matches[2], 'base64');
        const mimeInfo = await fromBuffer(imageBuffer);

        if (!mimeInfo || !ALLOWED_MIMETYPES.includes(mimeInfo.mime)) {
            return res.status(400).json({
                error_code: 'INVALID_TYPE',
                err_desc: `File type ${mimeInfo?.mime || 'unknown'} is not allowed`
            });
        }

        // Check file size
        if (imageBuffer.length > MAX_FILE_SIZE) {
            return res.status(413).json({
                error_code: 'FILE_TOO_LARGE',
                err_desc: `File size exceeds limit of ${MAX_FILE_SIZE / 1024 / 1024}MB`
            });
        }

        const frombody = fromapp || "default";
        const citizenId = cizid || "anonymous";

        // Sanitize and create directory
        const safeFolderName = (name) => name.replace(/[^a-zA-Z0-9_-]/g, '_');
        const pathupload = path.join('./uploads', safeFolderName(frombody), safeFolderName(citizenId));
        fs.mkdirSync(pathupload, { recursive: true });

        // Resize if needed
        if (IMAGE_TYPES.includes(mimeInfo.mime)) {
            const metadata = await sharp(imageBuffer).metadata();
            if (metadata.width > MAX_WIDTH || metadata.height > MAX_HEIGHT) {
                imageBuffer = await sharp(imageBuffer)
                    .resize(MAX_WIDTH, MAX_HEIGHT, { fit: 'inside', withoutEnlargement: true })
                    .toBuffer();
            }
        }

        const fileName = `${uuidv4()}.${mimeInfo.ext}`;
        const filePath = path.join(pathupload, fileName);

        fs.writeFileSync(filePath, imageBuffer);

        await Fileupload.create({
            file_id: fileName,
            mimetype: mimeInfo.mime,
            originalname: fileName,
            url: `${process.env.API_DOMAIN}/download/${frombody}/${fileName}`,
            truepath: filePath,
            size: imageBuffer.length,
            fromapp: frombody,
            citizen_id: citizenId
        });

        res.status(200).json({
            success: true,
            data: {
                file_id: fileName,
                mimetype: mimeInfo.mime,
                originalname: fileName,
                url: `${process.env.API_DOMAIN}/download/${frombody}/${fileName}`,
                size: imageBuffer.length,
                fromapp: frombody,
                citizen_id: citizenId
            }
        });

    } catch (err) {
        console.error('uploadImage error:', err);
        res.status(500).json({
            error_code: 'SERVER_ERROR',
            err_desc: err.message
        });
    }
});

// Download file (no auth required for public access)
app.get('/download/:fromapp/:id', async (req, res) => {
    try {
        const { fromapp, id } = req.params;

        const fileRecord = await Fileupload.findOne({
            where: { file_id: id, fromapp: fromapp }
        });

        if (!fileRecord) {
            return res.status(404).json({
                error_code: 'NOT_FOUND',
                err_desc: 'File not found'
            });
        }

        if (!fs.existsSync(fileRecord.truepath)) {
            return res.status(404).json({
                error_code: 'FILE_MISSING',
                err_desc: 'File not found on server'
            });
        }

        const mime = fileRecord.mimetype;
        const filename = encodeURIComponent(fileRecord.originalname);

        // Inline display for images and PDFs
        if (mime === 'application/pdf' || mime.startsWith('image/')) {
            res.setHeader('Content-disposition', `inline; filename*=UTF-8''${filename}`);
            res.type(mime);
            res.sendFile(path.resolve(fileRecord.truepath));
        } else {
            res.download(fileRecord.truepath, fileRecord.originalname);
        }

    } catch (err) {
        console.error('Download error:', err);
        res.status(500).json({
            error_code: 'SERVER_ERROR',
            err_desc: err.message
        });
    }
});

// Delete file (requires auth)
app.delete('/file/:id', authenticateApiKey, deleteLimiter, async (req, res) => {
    try {
        const { id } = req.params;
        const fromapp = req.headers['fromapp'] || req.headers['fromm'];
        const citizen_id = req.headers['cizid'];

        if (!fromapp) {
            return res.status(400).json({
                error_code: 'MISSING_PARAM',
                err_desc: 'fromapp header is required'
            });
        }

        const whereClause = { file_id: id, fromapp: fromapp };
        if (citizen_id) {
            whereClause.citizen_id = citizen_id;
        }

        const fileRecord = await Fileupload.findOne({ where: whereClause });

        if (!fileRecord) {
            return res.status(404).json({
                error_code: 'NOT_FOUND',
                err_desc: 'File not found or you do not have permission to delete it'
            });
        }

        // Delete physical file
        if (fs.existsSync(fileRecord.truepath)) {
            fs.unlinkSync(fileRecord.truepath);
        }

        // Delete database record
        await Fileupload.destroy({ where: whereClause });

        console.log(`Deleted: ${id} by ${fromapp}`);

        res.status(200).json({
            success: true,
            message: `File ${id} has been deleted`
        });

    } catch (err) {
        console.error('Delete error:', err);
        res.status(500).json({
            error_code: 'SERVER_ERROR',
            err_desc: err.message
        });
    }
});

// Legacy delete endpoint (backward compatibility)
app.delete('/:id', authenticateApiKey, deleteLimiter, async (req, res) => {
    req.params.id = req.params.id;
    const { id } = req.params;
    const fromapp = req.headers['fromapp'] || req.headers['fromm'] || 'x';
    const citizen_id = req.headers['cizid'] || 'nobody';

    try {
        const fileRecord = await Fileupload.findOne({
            where: { file_id: id, fromapp: fromapp, citizen_id: citizen_id }
        });

        if (!fileRecord) {
            return res.status(404).json({
                error_code: 'NOT_FOUND',
                err_desc: 'File not found'
            });
        }

        if (fs.existsSync(fileRecord.truepath)) {
            fs.unlinkSync(fileRecord.truepath);
        }

        await Fileupload.destroy({
            where: { file_id: id, fromapp: fromapp, citizen_id: citizen_id }
        });

        res.status(200).json({
            success: true,
            message: `${id} is Deleted`
        });

    } catch (err) {
        res.status(500).json({
            error_code: 'SERVER_ERROR',
            err_desc: err.message
        });
    }
});

// ===========================================
// Start Server
// ===========================================

sampleDb.authenticate()
    .then(() => {
        console.log('Database connected successfully');
        return sampleDb.sync();
    })
    .then(() => {
        console.log('Database synced');
        app.listen(process.env.PORT, () => {
            console.log(`Upload API running on port ${process.env.PORT}`);
            console.log(`Security: API Key authentication enabled`);
            console.log(`Rate limiting: enabled`);
            console.log(`Max file size: ${MAX_FILE_SIZE / 1024 / 1024}MB`);
        });
    })
    .catch((err) => {
        console.error('Database connection error:', err.message);
        process.exit(1);
    });
