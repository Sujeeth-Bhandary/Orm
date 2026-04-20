<?php
// Database configuration
$config = [
    'mysql' => [
        'host' => getenv('MYSQL_HOST') ?: 'localhost',
        'port' => getenv('MYSQL_PORT') ?: 3306,
        'user' => getenv('MYSQL_USER') ?: 'orm_user',
        'password' => getenv('MYSQL_PASSWORD') ?: 'orm_password',
        'database' => getenv('MYSQL_DATABASE') ?: 'orm_db',
    ],
    'postgresql' => [
        'host' => getenv('POSTGRES_HOST') ?: 'localhost',
        'port' => getenv('POSTGRES_PORT') ?: 5432,
        'user' => getenv('POSTGRES_USER') ?: 'orm_user',
        'password' => getenv('POSTGRES_PASSWORD') ?: 'orm_password',
        'database' => getenv('POSTGRES_DATABASE') ?: 'orm_db',
    ]
];

$currentDb = $_GET['db'] ?? 'mysql';
$action = $_POST['action'] ?? null;

// Initialize PDO connection
function getPDOConnection($dbType, $config) {
    try {
        if ($dbType === 'postgresql') {
            $dsn = "pgsql:host={$config['postgresql']['host']};port={$config['postgresql']['port']};dbname={$config['postgresql']['database']}";
            $pdo = new PDO($dsn, $config['postgresql']['user'], $config['postgresql']['password']);
        } else {
            $dsn = "mysql:host={$config['mysql']['host']};port={$config['mysql']['port']};dbname={$config['mysql']['database']};charset=utf8mb4";
            $pdo = new PDO($dsn, $config['mysql']['user'], $config['mysql']['password']);
        }
        $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        return $pdo;
    } catch (PDOException $e) {
        return null;
    }
}

$pdo = getPDOConnection($currentDb, $config);
$connectionStatus = $pdo ? 'Connected' : 'Disconnected';
$connectionClass = $pdo ? 'success' : 'danger';
?>

<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>RDBMS ORM - Database Manager</title>
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css" rel="stylesheet">
    <style>
        body {
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            min-height: 100vh;
            padding: 20px;
        }
        .container {
            max-width: 1200px;
            background: white;
            border-radius: 10px;
            box-shadow: 0 10px 40px rgba(0, 0, 0, 0.3);
            padding: 30px;
            margin-top: 20px;
        }
        .db-selector {
            display: flex;
            gap: 10px;
            margin-bottom: 20px;
        }
        .status-badge {
            font-size: 14px;
            padding: 8px 12px;
            border-radius: 5px;
        }
        .table-responsive {
            margin-top: 20px;
        }
        .form-section {
            background: #f8f9fa;
            padding: 20px;
            border-radius: 8px;
            margin-bottom: 20px;
        }
        h1 {
            color: #667eea;
            margin-bottom: 20px;
        }
        h3 {
            color: #764ba2;
            margin-top: 30px;
            margin-bottom: 15px;
        }
    </style>
</head>
<body>
    <div class="container">
        <h1>🗄️ RDBMS ORM - Database Manager</h1>
        
        <!-- Database Selection -->
        <div class="db-selector">
            <a href="?db=mysql" class="btn <?php echo $currentDb === 'mysql' ? 'btn-primary' : 'btn-outline-primary'; ?>">
                🐬 MySQL
            </a>
            <a href="?db=postgresql" class="btn <?php echo $currentDb === 'postgresql' ? 'btn-primary' : 'btn-outline-primary'; ?>">
                🐘 PostgreSQL
            </a>
        </div>

        <!-- Connection Status -->
        <div class="alert alert-<?php echo $connectionClass; ?> mb-20">
            <strong><?php echo ucfirst($currentDb); ?> Status:</strong> 
            <span class="status-badge badge bg-<?php echo $connectionClass; ?>">
                <?php echo $connectionStatus; ?>
            </span>
        </div>

        <?php if ($pdo): ?>
            <!-- Users Section -->
            <h3>👥 Users Table</h3>
            
            <!-- Add User Form -->
            <div class="form-section">
                <h5>Add New User</h5>
                <form method="POST" class="row g-3">
                    <input type="hidden" name="action" value="add_user">
                    <div class="col-md-3">
                        <input type="text" class="form-control" name="name" placeholder="Name" required>
                    </div>
                    <div class="col-md-3">
                        <input type="email" class="form-control" name="email" placeholder="Email" required>
                    </div>
                    <div class="col-md-3">
                        <input type="text" class="form-control" name="address" placeholder="Address">
                    </div>
                    <div class="col-md-3">
                        <button type="submit" class="btn btn-success w-100">Add User</button>
                    </div>
                </form>
            </div>

            <!-- Users Table -->
            <div class="table-responsive">
                <table class="table table-striped table-hover">
                    <thead class="table-dark">
                        <tr>
                            <th>ID</th>
                            <th>Name</th>
                            <th>Email</th>
                            <th>Address</th>
                            <th>DOB</th>
                            <th>Created At</th>
                            <th>Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        <?php
                        try {
                            $stmt = $pdo->query("SELECT * FROM users ORDER BY id DESC");
                            $users = $stmt->fetchAll(PDO::FETCH_ASSOC);
                            
                            if (empty($users)) {
                                echo '<tr><td colspan="7" class="text-center text-muted">No users found</td></tr>';
                            } else {
                                foreach ($users as $user) {
                                    echo '<tr>';
                                    echo '<td>' . htmlspecialchars($user['id']) . '</td>';
                                    echo '<td>' . htmlspecialchars($user['name']) . '</td>';
                                    echo '<td>' . htmlspecialchars($user['email']) . '</td>';
                                    echo '<td>' . htmlspecialchars($user['address'] ?? '-') . '</td>';
                                    echo '<td>' . htmlspecialchars($user['dob'] ?? '-') . '</td>';
                                    echo '<td>' . htmlspecialchars($user['created_at']) . '</td>';
                                    echo '<td>';
                                    echo '<form method="POST" style="display:inline;">';
                                    echo '<input type="hidden" name="action" value="delete_user">';
                                    echo '<input type="hidden" name="user_id" value="' . $user['id'] . '">';
                                    echo '<button type="submit" class="btn btn-sm btn-danger" onclick="return confirm(\'Delete this user?\')">Delete</button>';
                                    echo '</form>';
                                    echo '</td>';
                                    echo '</tr>';
                                }
                            }
                        } catch (Exception $e) {
                            echo '<tr><td colspan="7" class="text-danger">Error: ' . htmlspecialchars($e->getMessage()) . '</td></tr>';
                        }
                        ?>
                    </tbody>
                </table>
            </div>

            <!-- Employees Section -->
            <h3>👔 Employees Table</h3>
            
            <!-- Add Employee Form -->
            <div class="form-section">
                <h5>Add New Employee</h5>
                <form method="POST" class="row g-3">
                    <input type="hidden" name="action" value="add_employee">
                    <div class="col-md-3">
                        <input type="text" class="form-control" name="name" placeholder="Name" required>
                    </div>
                    <div class="col-md-2">
                        <input type="text" class="form-control" name="position" placeholder="Position">
                    </div>
                    <div class="col-md-2">
                        <input type="text" class="form-control" name="department" placeholder="Department">
                    </div>
                    <div class="col-md-2">
                        <input type="number" class="form-control" name="salary" placeholder="Salary" step="0.01">
                    </div>
                    <div class="col-md-3">
                        <button type="submit" class="btn btn-success w-100">Add Employee</button>
                    </div>
                </form>
            </div>

            <!-- Employees Table -->
            <div class="table-responsive">
                <table class="table table-striped table-hover">
                    <thead class="table-dark">
                        <tr>
                            <th>ID</th>
                            <th>Name</th>
                            <th>Position</th>
                            <th>Department</th>
                            <th>Salary</th>
                            <th>Created At</th>
                            <th>Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        <?php
                        try {
                            $stmt = $pdo->query("SELECT * FROM employees ORDER BY id DESC");
                            $employees = $stmt->fetchAll(PDO::FETCH_ASSOC);
                            
                            if (empty($employees)) {
                                echo '<tr><td colspan="7" class="text-center text-muted">No employees found</td></tr>';
                            } else {
                                foreach ($employees as $emp) {
                                    echo '<tr>';
                                    echo '<td>' . htmlspecialchars($emp['id']) . '</td>';
                                    echo '<td>' . htmlspecialchars($emp['name']) . '</td>';
                                    echo '<td>' . htmlspecialchars($emp['position'] ?? '-') . '</td>';
                                    echo '<td>' . htmlspecialchars($emp['department'] ?? '-') . '</td>';
                                    echo '<td>$' . htmlspecialchars(number_format($emp['salary'] ?? 0, 2)) . '</td>';
                                    echo '<td>' . htmlspecialchars($emp['created_at']) . '</td>';
                                    echo '<td>';
                                    echo '<form method="POST" style="display:inline;">';
                                    echo '<input type="hidden" name="action" value="delete_employee">';
                                    echo '<input type="hidden" name="employee_id" value="' . $emp['id'] . '">';
                                    echo '<button type="submit" class="btn btn-sm btn-danger" onclick="return confirm(\'Delete this employee?\')">Delete</button>';
                                    echo '</form>';
                                    echo '</td>';
                                    echo '</tr>';
                                }
                            }
                        } catch (Exception $e) {
                            echo '<tr><td colspan="7" class="text-danger">Error: ' . htmlspecialchars($e->getMessage()) . '</td></tr>';
                        }
                        ?>
                    </tbody>
                </table>
            </div>

        <?php else: ?>
            <div class="alert alert-danger">
                <h4>Failed to connect to <?php echo ucfirst($currentDb); ?></h4>
                <p>Please ensure the database service is running in Docker.</p>
            </div>
        <?php endif; ?>
    </div>

    <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/js/bootstrap.bundle.min.js"></script>
</body>
</html>

<?php
// Handle form submissions
if ($action && $pdo) {
    try {
        if ($action === 'add_user') {
            $stmt = $pdo->prepare("INSERT INTO users (name, email, address, created_by, updated_by) VALUES (?, ?, ?, 1, 1)");
            $stmt->execute([$_POST['name'], $_POST['email'], $_POST['address']]);
            header("Location: ?db=$currentDb");
            exit;
        } elseif ($action === 'delete_user') {
            $stmt = $pdo->prepare("DELETE FROM users WHERE id = ?");
            $stmt->execute([$_POST['user_id']]);
            header("Location: ?db=$currentDb");
            exit;
        } elseif ($action === 'add_employee') {
            $stmt = $pdo->prepare("INSERT INTO employees (name, position, department, salary, created_by, updated_by) VALUES (?, ?, ?, ?, 1, 1)");
            $stmt->execute([$_POST['name'], $_POST['position'], $_POST['department'], $_POST['salary']]);
            header("Location: ?db=$currentDb");
            exit;
        } elseif ($action === 'delete_employee') {
            $stmt = $pdo->prepare("DELETE FROM employees WHERE id = ?");
            $stmt->execute([$_POST['employee_id']]);
            header("Location: ?db=$currentDb");
            exit;
        }
    } catch (Exception $e) {
        // Errors will be displayed in the page
    }
}
?>
