
import { DB } from "./core/db.js";
import { MySqlDriver } from "./drivers/mysql.driver.js";
import { PostgreSqlDriver } from "./drivers/postgresql.driver.js";
import { Employee } from "./entities/employee.entity.js";
import { User } from "./entities/user.entity.js";

// ============================================
// CHOOSE DATABASE: 'mysql' or 'postgresql'
// ============================================
const DB_TYPE = process.env.DB_TYPE || 'mysql';

// Initialize database driver
if (DB_TYPE === 'postgresql') {
    DB.setDriver(new PostgreSqlDriver({
        host: 'localhost',
        user: 'orm_user',
        password: 'orm_password',
        database: 'orm_db',
    }));
    console.log("🔵 PostgreSQL driver configured");
} else {
    DB.setDriver(new MySqlDriver({
        host: 'localhost',
        user: 'orm_user',
        password: 'orm_password',
        database: 'orm_db',
    }));
    console.log("🟡 MySQL driver configured");
}

// Optional: Enable debug logging
DB.setDebug(true, true);

async function bootstrap(): Promise<void> {
    try {
        console.log("✓ Database driver initialized");
        await DB.driver.connect();
        console.log("✓ Connected to database\n");

        console.log("--- User Example ---");
        const newUser = new User({
            name: 'John Doe',
            address: 'Mangalore',
            dob: new Date('1990-01-01'),
            email: 'john.doe@example.com',
            createdAt: new Date(),
            createdBy: 1,
            updatedAt: new Date(),
            updatedBy: 1
        });
        console.log("User object created:", newUser);
        await newUser.save();
        console.log("✓ User saved to database");

        console.log("\n--- Additional User 1 ---");
        const user2 = new User({
            name: 'Alice Johnson',
            address: 'Bangalore',
            dob: new Date('1992-05-15'),
            email: 'alice.johnson@example.com',
            createdAt: new Date(),
            createdBy: 1,
            updatedAt: new Date(),
            updatedBy: 1
        });
        console.log("User object created:", user2);
        await user2.save();
        console.log("✓ User saved to database");

        console.log("\n--- Additional User 2 ---");
        const user3 = new User({
            name: 'Bob Smith',
            address: 'Delhi',
            dob: new Date('1988-12-20'),
            email: 'bob.smith@example.com',
            createdAt: new Date(),
            createdBy: 1,
            updatedAt: new Date(),
            updatedBy: 1
        });
        console.log("User object created:", user3);
        await user3.save();
        console.log("✓ User saved to database");

        console.log("\n--- Employee Example ---");
        const newEmployee = new Employee({
            name: 'Jane Smith',
            position: 'Software Engineer',
            department: 'Engineering',
            salary: 90000,
            createdAt: new Date(),
            createdBy: 1,
            updatedAt: new Date(),
            updatedBy: 1
        });
        console.log("Employee object created:", newEmployee);
        await newEmployee.save();
        console.log("✓ Employee saved to database");

        console.log("\n--- Additional Employee 1 ---");
        const employee2 = new Employee({
            name: 'Michael Brown',
            position: 'Senior Developer',
            department: 'Engineering',
            salary: 120000,
            createdAt: new Date(),
            createdBy: 1,
            updatedAt: new Date(),
            updatedBy: 1
        });
        console.log("Employee object created:", employee2);
        await employee2.save();
        console.log("✓ Employee saved to database");

        console.log("\n--- Additional Employee 2 ---");
        const employee3 = new Employee({
            name: 'Sarah Williams',
            position: 'Product Manager',
            department: 'Product',
            salary: 110000,
            createdAt: new Date(),
            createdBy: 1,
            updatedAt: new Date(),
            updatedBy: 1
        });
        console.log("Employee object created:", employee3);
        await employee3.save();
        console.log("✓ Employee saved to database");

        console.log("\n--- Additional Employee 3 ---");
        const employee4 = new Employee({
            name: 'David Taylor',
            position: 'DevOps Engineer',
            department: 'Infrastructure',
            salary: 105000,
            createdAt: new Date(),
            createdBy: 1,
            updatedAt: new Date(),
            updatedBy: 1
        });
        console.log("Employee object created:", employee4);
        await employee4.save();
        console.log("✓ Employee saved to database");

        console.log("\n--- Fetching Users ---");
        const users = await User.findAll();
        console.log(`✓ Found ${users.length} users`);

        console.log("\n--- Fetching Employees ---");
        const employees = await Employee.findAll();
        console.log(`✓ Found ${employees.length} employees`);

        console.log("\n✓ All examples completed successfully");
    } catch (err) {
        console.error("Application startup failed:", err);
    } finally {
        try {
            await DB.driver.disconnect();
            console.log("\n✓ Disconnected from database");
        } catch (err) {
            console.error("Error disconnecting from database:", err);
        }
    }
}

void bootstrap();