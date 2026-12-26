# a fresh copy of the worktree for browser runs (never -u: a file changed in the copy would stay)
D=/tmp/claude-0/s/543019230490/scratchpad/ws/snap; rm -rf $D; mkdir -p $D; cd /tmp/claude-0/s/543019230490/scratchpad/wt/struct-walls && cp -r index.html js css lib data $D/; diff -rq js $D/js; du -sh $D
