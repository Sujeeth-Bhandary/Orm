-- PostgreSQL initialization script
CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    address VARCHAR(255),
    dob DATE,
    email VARCHAR(255) UNIQUE NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_by INTEGER,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_by INTEGER
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_name ON users(name);

-- Create employees table
CREATE TABLE IF NOT EXISTS employees (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    position VARCHAR(255),
    department VARCHAR(255),
    salary DECIMAL(10, 2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_by INTEGER,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_by INTEGER
);

CREATE INDEX IF NOT EXISTS idx_employees_department ON employees(department);
CREATE INDEX IF NOT EXISTS idx_employees_name ON employees(name);

-- Insert sample data
INSERT INTO users (name, address, dob, email, created_by, updated_by) VALUES
('John Doe', '123 Main St', '1990-01-15', 'john.doe@example.com', 1, 1),
('Jane Smith', '456 Oak Ave', '1985-05-20', 'jane.smith@example.com', 1, 1),
('Bob Johnson', '789 Pine Rd', '1992-03-10', 'bob.johnson@example.com', 1, 1);

INSERT INTO employees (name, position, department, salary, created_by, updated_by) VALUES
('Alice Brown', 'Senior Developer', 'Engineering', 120000, 1, 1),
('Charlie Wilson', 'Product Manager', 'Product', 110000, 1, 1),
('Diana Martinez', 'Data Scientist', 'Engineering', 115000, 1, 1);
