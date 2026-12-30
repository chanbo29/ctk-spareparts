#!/bin/bash
# Run on the VPS after pushing from your PC:  bash /www/wwwroot/ctk-spareparts/deploy.sh
set -e
cd /www/wwwroot/ctk-spareparts
git pull --ff-only
cd backend
source venv/bin/activate
pip install -q -r requirements.txt
python manage.py migrate --noinput
chown -R www:www /www/wwwroot/ctk-spareparts
systemctl restart ctk
echo "Done. Site updated."
