const express = require('express');
const mysql = require('mysql2');
const multer = require('multer');
const path = require('path');
const bcrypt = require('bcryptjs');
const session = require('express-session');
//const cookieParser = require('cookie-parser');
const helmet = require('helmet');
//const csrf = require('csurf');
const rateLimit = require('express-rate-limit');
const { body, validationResult } = require('express-validator');
require('dotenv').config();

// --- 1. KHỞI TẠO APP (PHẢI CÓ DÒNG NÀY TRƯỚC KHI DÙNG app.use) ---
const app = express();

// --- 2. CẤU HÌNH RATE LIMIT (Chống Brute Force login) ---
const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 phút
    max: 10, // Giới hạn 10 lần thử
    message: "Thử quá nhiều lần, vui lòng quay lại sau 15 phút."
});

// --- 3. MIDDLEWARES CƠ BẢN & BẢO MẬT (Sắp xếp theo thứ tự ưu tiên) ---

// Bảo vệ HTTP Headers bằng Helmet
app.use(helmet()); 

// Cấu hình CSP để Helmet không chặn ảnh của bạn
app.use(
  helmet.contentSecurityPolicy({
    useDefaults: true,
    directives: {
      "script-src": ["'self'", "https://cdn.jsdelivr.net", "'unsafe-inline'"], // Cho phép chạy Script Bootstrap và Script inline
      "style-src": ["'self'", "https://cdn.jsdelivr.net", "https://fonts.googleapis.com", "'unsafe-inline'"], // Cho phép CSS Bootstrap
      "img-src": ["'self'", "data:", "https:", "http:"],
      "connect-src": ["'self'", "https://cdn.jsdelivr.net"],
    },
  })
);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
//app.use(cookieParser()); // Cần thiết cho CSRF

// --- 4. SESSION CONFIG (Phải chạy TRƯỚC CSRF) ---
app.use(session({
    secret: 'phong_store_secret_key',
    resave: false,
    saveUninitialized: true,
    cookie: { 
        httpOnly: true, // Chống XSS lấy cắp session
        secure: false,  // false vì dùng localhost
        sameSite: 'strict',
        maxAge: 3600000 
    }
}));

// --- 5. CSRF PROTECTION & LOCALS TOKEN ---
//const csrfProtection = csrf({ cookie: false }); // Sử dụng session để lưu token

// Áp dụng bảo vệ CSRF toàn cục và truyền token ra EJS
/*app.use(csrfProtection); 
app.use((req, res, next) => {
    res.locals.csrfToken = req.csrfToken();
    // Giữ lại các biến locals cũ của Toàn
    res.locals.user = req.session.user || null;
    res.locals.cart = req.session.cart || [];
    next();
});*/

// --- 6. ÁP DỤNG RATE LIMIT CHO ROUTE LOGIN ---
app.use('/login', loginLimiter);

// --- 7. CẤU HÌNH VIEW ENGINE & STATIC FILES ---
app.set('view engine', 'ejs');
app.use(express.static('public'));
app.use('/uploads', express.static('public/uploads'));

// --- TIẾP THEO LÀ CÁC ROUTE CỦA TOÀN (Register, Login, Cart, Admin...) ---

// --- 1. CONFIG MIDDLEWARE ---
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.set('view engine', 'ejs');
app.use(express.static('public'));
app.use('/uploads', express.static('public/uploads'));

app.use(session({
    secret: 'phong_store_secret_key',
    resave: false,
    saveUninitialized: true,
    cookie: { 
        httpOnly: true, // Ngăn chặn JavaScript truy cập Cookie (Chống XSS lấy Session)
        secure: false,  // Để false nếu chạy localhost, true nếu dùng HTTPS
        sameSite: 'strict', // Chỉ gửi cookie cho cùng một trang web
        maxAge: 3600000 
    }
}));

// Middleware truyền dữ liệu user và cart ra toàn bộ file EJS
app.use((req, res, next) => {
    res.locals.csrfToken = ''; // Truyền rỗng để các file EJS không bị lỗi crash
    res.locals.user = req.session.user || null;
    res.locals.cart = req.session.cart || [];
    next();
});

// --- 2. CONFIG MULTER (UPLOAD FILE) ---
const storage = multer.diskStorage({
    destination: './public/uploads/',
    filename: (req, file, cb) => {
        cb(null, 'product-' + Date.now() + path.extname(file.originalname));
    }
});
const upload = multer({ storage: storage });

// --- 3. KẾT NỐI DATABASE (QUAN TRỌNG: multipleStatements phải là true) ---
const db = mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASS || '123456',
    database: process.env.DB_NAME || 'ecommerce_db',
    multipleStatements: true // BẮT BUỘC có dòng này để chạy được 2 lệnh SQL cùng lúc
});

db.connect((err) => {
    if (err) {
        console.error('❌ Lỗi kết nối Database: ' + err.stack);
        return;
    }
    console.log('✅ Đã kết nối MySQL thành công!');
});

// --- 4. ROUTES NGƯỜI DÙNG & SẢN PHẨM ---

// Trang chủ & Tìm kiếm & Lọc danh mục
app.get('/', (req, res) => {
    const { query, category } = req.query;
    let sql = "SELECT * FROM products WHERE 1=1";
    let params = [];

    if (query) {
        sql += " AND name LIKE ?";
        params.push(`%${query}%`);
    }
    if (category) {
        sql += " AND categoryId = ?";
        params.push(category);
    }

    db.query(sql, params, (err, results) => {
        if (err) return res.status(500).send("Lỗi truy vấn");
        res.render('index', { products: results });
    });
});

// CHI TIẾT SẢN PHẨM (ĐÃ FIX LỖI COMMENTS NOT DEFINED)
app.get('/product/:id', (req, res) => {
    const pId = req.params.id;
    // Chạy 2 lệnh SQL: 1 lấy SP, 2 lấy bình luận
    const sql = "SELECT * FROM products WHERE id = ?; SELECT * FROM comments WHERE productId = ? ORDER BY created_at DESC";

    db.query(sql, [pId, pId], (err, results) => {
        if (err) return res.status(500).send(err.message);

        if (results[0].length > 0) {
            // results[0][0] là sản phẩm, results[1] là mảng bình luận
            res.render('product-detail', { 
                product: results[0][0], 
                comments: results[1] || [] // Gửi mảng bình luận qua EJS
            });
        } else {
            res.status(404).send('Không tìm thấy sản phẩm!');
        }
    });
});

// Gửi bình luận
app.post('/product/comment', (req, res) => {
    if (!req.session.user) return res.status(401).send("Cần đăng nhập");
    const { productId, content } = req.body;
    const { id: userId, fullname } = req.session.user;

    const sql = "INSERT INTO comments (productId, userId, fullname, content) VALUES (?, ?, ?, ?)";
    db.query(sql, [productId, userId, fullname, content], (err) => {
        if (err) throw err;
        res.redirect(`/product/${productId}`);
    });
});

// --- 5. AUTHENTICATION ---
app.get('/login', (req, res) => res.render('login'));
app.post('/login', (req, res) => {
    const { email, password } = req.body;
    db.query("SELECT * FROM users WHERE email = ?", [email], async (err, results) => {
        if (err || results.length === 0) return res.send("Tài khoản không tồn tại!");
        const user = results[0];
        if (await bcrypt.compare(password, user.password)) {
            req.session.user = user;
            res.redirect(user.role === 'admin' ? '/admin' : '/');
        } else {
            res.send("Sai mật khẩu!");
        }
    });
});

app.get('/register', (req, res) => res.render('register'));
app.post('/register', async (req, res) => {
    const { fullname, email, password } = req.body;
    const hashedPassword = await bcrypt.hash(password, 10);
    const sql = "INSERT INTO users (fullname, email, password, role) VALUES (?, ?, ?, 'user')";
    db.query(sql, [fullname, email, hashedPassword], (err) => {
        if (err) return res.send("Lỗi đăng ký");
        res.redirect('/login');
    });
});

app.get('/logout', (req, res) => {
    req.session.destroy();
    res.redirect('/');
});

// --- 6. GIỎ HÀNG (CART) ---

// A. Thêm vào giỏ (Sửa từ /add-to-cart thành /cart/add để khớp với Form)
app.post('/cart/add', (req, res) => {
    const { productId } = req.body;
    if (!req.session.cart) req.session.cart = [];

    db.query("SELECT * FROM products WHERE id = ?", [productId], (err, results) => {
        if (err || results.length === 0) return res.redirect('/');
        
        const product = results[0];
        const idx = req.session.cart.findIndex(i => i.id == productId);
        
        if (idx > -1) {
            req.session.cart[idx].quantity += 1;
        } else {
            // Chỉ lấy các trường cần thiết để nhẹ Session
            req.session.cart.push({ 
                id: product.id, 
                name: product.name, 
                price: product.price, 
                image: product.image, 
                quantity: 1 
            });
        }
        res.redirect('/cart');
    });
});

// B. Thêm Ajax (Dành cho icon giỏ hàng ở trang chủ - Không load trang)
app.post('/add-to-cart-ajax', (req, res) => {
    const { productId } = req.body;
    if (!req.session.cart) req.session.cart = [];

    db.query("SELECT * FROM products WHERE id = ?", [productId], (err, results) => {
        if (err || results.length === 0) return res.json({ success: false });
        
        const product = results[0];
        const idx = req.session.cart.findIndex(i => i.id == productId);
        
        if (idx > -1) {
            req.session.cart[idx].quantity += 1;
        } else {
            req.session.cart.push({ 
                id: product.id, 
                name: product.name, 
                price: product.price, 
                image: product.image, 
                quantity: 1 
            });
        }
        // Trả về số lượng loại sản phẩm khác nhau trong giỏ để cập nhật Badge
        res.json({ success: true, cartCount: req.session.cart.length });
    });
});

// C. Cập nhật số lượng (Tăng/Giảm ở trang Cart)
app.post('/cart/update', (req, res) => {
    const { productId, action } = req.body;
    if (!req.session.cart) return res.redirect('/cart');

    const idx = req.session.cart.findIndex(i => i.id == productId);
    if (idx > -1) {
        if (action === 'increase') {
            req.session.cart[idx].quantity += 1;
        } else if (action === 'decrease') {
            req.session.cart[idx].quantity -= 1;
            // Nếu giảm xuống 0 thì xóa luôn sản phẩm
            if (req.session.cart[idx].quantity <= 0) {
                req.session.cart.splice(idx, 1);
            }
        }
    }
    res.redirect('/cart');
});

// D. Xóa sản phẩm (Route mà Toàn đang thiếu)
app.get('/cart/remove/:id', (req, res) => {
    const productId = req.params.id;
    if (req.session.cart) {
        req.session.cart = req.session.cart.filter(item => item.id != productId);
    }
    res.redirect('/cart');
});

// E. Hiển thị trang Giỏ hàng
app.get('/cart', (req, res) => {
    const cart = req.session.cart || [];
    const total = cart.reduce((s, i) => s + (i.price * i.quantity), 0);
    res.render('cart', { cart: cart, total: total });
});

// --- 7. ADMIN DASHBOARD (FIX LỖI NaN & GROUP BY) ---
app.get('/admin', (req, res) => {
    if (!req.session.user || req.session.user.role !== 'admin') return res.redirect('/login');
    
    // Đã sửa câu SQL số 5: Thêm MAX() vào trong DATE_FORMAT
    const sql = `
        SELECT * FROM products;
        SELECT COUNT(*) as total FROM products;
        SELECT COUNT(*) as total FROM orders;
        SELECT IFNULL(SUM(total_amount), 0) as total FROM orders WHERE status = 'confirmed';
        SELECT DATE_FORMAT(MAX(created_at), '%d/%m') as date, SUM(total_amount) as daily_revenue FROM orders WHERE status = 'confirmed' GROUP BY DATE(created_at) ORDER BY DATE(created_at) DESC LIMIT 7;
    `;
    
    db.query(sql, (err, results) => {
        if (err) {
            console.error("LỖI DATABASE TẠI TRANG ADMIN:", err); 
            return res.status(500).send("Lỗi kết nối cơ sở dữ liệu. Hãy kiểm tra Terminal trong VSCode!"); 
        }
        
        const stats = {
            totalProducts: results[1][0].total,
            totalOrders: results[2][0].total,
            totalRevenue: parseFloat(results[3][0].total)
        };
        
        const chartData = results[4] ? results[4].reverse() : []; 
        res.render('admin-dashboard', { products: results[0], stats, chartData });
    });
});

// Thêm SP Admin
app.post('/admin/product/add', upload.single('image'), (req, res) => {
    const { name, price, description, categoryId } = req.body;
    const image = req.file ? req.file.filename : 'default.jpg';
    const sql = "INSERT INTO products (name, price, image, description, categoryId) VALUES (?, ?, ?, ?, ?)";
    db.query(sql, [name, price, image, description, categoryId], () => res.redirect('/admin'));
});

// B. Route trang Checkout
app.get('/checkout', (req, res) => {
    if (!req.session.user) return res.redirect('/login');
    const cart = req.session.cart || [];
    if (cart.length === 0) return res.redirect('/cart');
    const total = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    res.render('checkout', { cart, total });
});

app.post('/place-order', (req, res) => {
    // Nếu giỏ hàng trống thì đuổi về trang chủ hoặc trang giỏ hàng ngay lập tức
if (!req.session.cart || req.session.cart.length === 0) {
    return res.redirect('/cart'); 
}
    if (!req.session.user) return res.redirect('/login');
    
    const { fullname, phone, address } = req.body;
    const cart = req.session.cart || [];
    const total = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    const userId = req.session.user.id;

    // SỬA LẠI TÊN CỘT CHO KHỚP VỚI ẢNH MYSQL CỦA BẠN:
    // user_id và total_amount (thay vì userId, totalAmount)
    const sql = "INSERT INTO orders (user_id, total_amount, fullname, phone, address, status) VALUES (?, ?, ?, ?, ?, 'pending')";
    
    db.query(sql, [userId, total, fullname, phone, address], (err, results) => {
        if (err) {
            console.error("❌ Lỗi Database chi tiết:", err);
            return res.status(500).send("Lỗi: " + err.message); // Hiện lỗi trực tiếp để soi cho dễ
        }
        const orderId = results.insertId;
        req.session.cart = [];

        // Điều hướng người dùng sang trang thành công
        res.redirect('/order-success?orderId=' + orderId + '&name=' + fullname);
    });
});

// Route hiển thị danh sách đơn hàng cho Admin
app.get('/admin/orders', (req, res) => {
    // 1. Kiểm tra quyền Admin (Chống người lạ truy cập)
    if (!req.session.user || req.session.user.role !== 'admin') {
        return res.redirect('/login');
    }

    // 2. Lấy toàn bộ đơn hàng từ Database, sắp xếp đơn mới nhất lên đầu
    const sql = "SELECT * FROM orders ORDER BY created_at DESC";
    
    db.query(sql, (err, results) => {
        if (err) {
            console.error("Lỗi lấy danh sách đơn hàng:", err);
            return res.status(500).send("Lỗi hệ thống");
        }
        
        // 3. Trả về file giao diện admin-orders.ejs
        res.render('admin-orders', { orders: results });
    });
});

// Route cập nhật trạng thái đơn hàng
app.post('/admin/orders/update-status', (req, res) => {
    // 1. Kiểm tra quyền Admin
    if (!req.session.user || req.session.user.role !== 'admin') {
        return res.status(403).send("Không có quyền");
    }

    const { orderId, status } = req.body;

    // 2. Cập nhật vào Database
    const sql = "UPDATE orders SET status = ? WHERE id = ?";
    
    db.query(sql, [status, orderId], (err, result) => {
        if (err) {
            console.error("Lỗi cập nhật trạng thái:", err);
            return res.status(500).send("Lỗi cập nhật");
        }
        
        // 3. Cập nhật xong thì quay lại trang danh sách đơn hàng
        res.redirect('/admin/orders');
    });
});

// 1. Route hiển thị form sửa sản phẩm
app.get('/admin/product/edit/:id', (req, res) => {
    if (!req.session.user || req.session.user.role !== 'admin') return res.redirect('/login');
    
    const productId = req.params.id;
    // Lấy thông tin sản phẩm và danh sách danh mục để hiện dropdown
    const sql = "SELECT * FROM products WHERE id = ?; SELECT * FROM categories";
    
    db.query(sql, [productId], (err, results) => {
        if (err || results[0].length === 0) return res.redirect('/admin');
        
        res.render('admin-product-edit', { 
            product: results[0][0], 
            categories: results[1] 
        });
    });
});

// 2. Route xử lý lưu dữ liệu sau khi sửa
app.post('/admin/product/edit/:id', upload.single('image'), (req, res) => {
    const productId = req.params.id;
    const { name, price, description, categoryId } = req.body;
    let sql, params;

    if (req.file) {
        // Nếu có upload ảnh mới
        const image = req.file.filename;
        sql = "UPDATE products SET name=?, price=?, description=?, categoryId=?, image=? WHERE id=?";
        params = [name, price, description, categoryId, image, productId];
    } else {
        // Nếu giữ nguyên ảnh cũ
        sql = "UPDATE products SET name=?, price=?, description=?, categoryId=? WHERE id=?";
        params = [name, price, description, categoryId, productId];
    }

    db.query(sql, params, (err) => {
        if (err) return res.status(500).send("Lỗi cập nhật sản phẩm");
        res.redirect('/admin');
    });
});

// Route hiển thị trang đặt hàng thành công
app.get('/order-success', (req, res) => {
    // Lấy thông tin từ trên đường link (URL) xuống
    const maDonHang = req.query.orderId;
    const tenKhach = req.query.name;

    // Mở file order-success.ejs và ném dữ liệu sang cho nó
    res.render('order-success', { 
        orderId: maDonHang,
        customerName: tenKhach 
    });
});


// --- 8. START SERVER ---
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`🚀 Web chạy tại: http://localhost:${PORT}`));