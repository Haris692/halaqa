tr -d '\r' < /mnt/c/Users/Haris/halaqa-transfert/sauvegarder.sh > /opt/halaqa/sauvegarder.sh; chmod 700 /opt/halaqa/sauvegarder.sh
printf '[Unit]\nDescription=Sauvegarde Halaqa\n[Service]\nType=oneshot\nExecStart=/opt/halaqa/sauvegarder.sh\n' > /etc/systemd/system/halaqa-sauvegarde.service
printf '[Unit]\nDescription=Sauvegarde Halaqa chaque nuit\n[Timer]\nOnCalendar=*-*-* 03:00\nPersistent=true\n[Install]\nWantedBy=timers.target\n' > /etc/systemd/system/halaqa-sauvegarde.timer
systemctl daemon-reload; systemctl enable --now halaqa-sauvegarde.timer >/dev/null 2>&1
systemctl start halaqa-sauvegarde.service; ls -la /opt/halaqa/sauvegardes /mnt/d/halaqa-sauvegardes | grep -v total
