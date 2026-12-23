# Runs once, when the MySQL volume is first created.
# Lets the app user create the test databases (booking_test_1, booking_test_2, ...).
mysql -uroot -p"$MYSQL_ROOT_PASSWORD" -e "GRANT ALL ON \`booking\\_test\\_%\`.* TO '$MYSQL_USER'@'%';"
