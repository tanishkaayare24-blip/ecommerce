# Starts a local (non-Docker) MySQL 8.4 installed via `winget install Oracle.MySQL`.
# First run initializes a data directory in your user profile with an empty root password,
# then creates the `ecommerce` / `ecommerce_test` databases and the `shop` user.
$bin = "C:\Program Files\MySQL\MySQL Server 8.4\bin"
$data = "$env:USERPROFILE\mysql-data"
$firstRun = -not (Test-Path $data)

if ($firstRun) {
  & "$bin\mysqld.exe" --initialize-insecure --datadir="$data" --console
}

Start-Process -FilePath "$bin\mysqld.exe" -ArgumentList "--datadir=`"$data`"", "--port=3306" -WindowStyle Hidden

for ($i = 0; $i -lt 30; $i++) {
  & "$bin\mysql.exe" -uroot -e "SELECT 1" *> $null
  if ($LASTEXITCODE -eq 0) { break }
  Start-Sleep 1
}

& "$bin\mysql.exe" -uroot -e @"
CREATE DATABASE IF NOT EXISTS ecommerce;
CREATE DATABASE IF NOT EXISTS ecommerce_test;
CREATE USER IF NOT EXISTS 'shop'@'localhost' IDENTIFIED BY 'shop_password';
GRANT ALL PRIVILEGES ON *.* TO 'shop'@'localhost';
FLUSH PRIVILEGES;
"@
Write-Host "MySQL is running on localhost:3306"
