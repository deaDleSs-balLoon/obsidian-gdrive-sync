# Продолжение работы на другом компьютере

В новом пустом каталоге рабочего пространства выполните:

```sh
git clone --branch patched git@github.com:deaDleSs-balLoon/obsidian-gdrive-sync.git
git -C obsidian-gdrive-sync remote add upstream https://github.com/stravo1/obsidian-gdrive-sync.git
git -C obsidian-gdrive-sync fetch upstream
git -C obsidian-gdrive-sync branch --track master origin/master
cp obsidian-gdrive-sync/workspace/AGENTS.md .
cp -r obsidian-gdrive-sync/workspace/agent-docs .
```

Откройте этот каталог в VS Code. С запущенным Obsidian определите имя vault через
`obsidian vaults verbose` и путь через `obsidian vault="ИМЯ" vault info=path`.
Укажите фактический абсолютный путь в команде ниже. Выполняйте её из корня
workspace при наличии установленного плагина.

```sh
ln -s -- '/путь/к/vault/.obsidian/plugins/obsidian-gdrive-sync' obsidian-gdrive-sync-working-copy
cd obsidian-gdrive-sync
./build-local-release.sh
```

Комплект находится в `dist/local-release/`. Установка выполняется по
`agent-docs/obsidian.md`. Ветки разработки и удалённые ссылки описаны в
`AGENTS.md`. Изменения инструкций переносите в шаблон `workspace/` в ветке
`patched`. Документацию проекта читайте через Obsidian CLI.
