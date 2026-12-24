// What the page's bridge would send, kept in a log for sprint-check.cs. Mono
// maps the engine's __Internal calls here (sprint-check.sh). No sockets.
#define MOST 65536
static int count, kinds[MOST], details[MOST];
static unsigned int numbers[MOST];
static void sent(int kind, unsigned int number, int detail) {
    if (count == MOST) return;
    kinds[count] = kind; numbers[count] = number; details[count++] = detail;
}
int sent_count(void) { return count; }
int sent_kind(int i) { return kinds[i]; }
int sent_detail(int i) { return details[i]; }
unsigned int sent_number(int i) { return numbers[i]; }
void StaticVoidSession_JoinRoom(const char *o, const char *room) {}
void StaticVoidSession_Disconnect(const char *o) {}
void StaticVoidSession_SetKit(const char *o, int kit) {}
void StaticVoidSession_SetDrawn(const char *o, int drawn) {}
void StaticVoidSession_MoveIntent(const char *o, int dx, int dy) {}
void StaticVoidSession_Walk(const char *o, unsigned int n, int mx, int mz) { sent(1, n, 0); }
void StaticVoidSession_Step(const char *o, unsigned int n, int mx, int mz, int act) { sent(1, n, act); }
void StaticVoidSession_CancelAttack(const char *o) { sent(2, 0, 0); }
void StaticVoidSession_SetBlocking(const char *o, int on, int ax, int az) { sent(3, 0, on); }
void StaticVoidSession_ActionIntent(const char *o, unsigned int n, unsigned int choice) { sent(4, n, (int)choice); }
void StaticVoidSession_WindUp(const char *o, unsigned int n, int ax, int az, int strafe) { sent(5, n, 0); }
void StaticVoidSession_Swing(const char *o, unsigned int n, int ax, int az, int strafe) { sent(5, n, 0); }
void StaticVoidSession_ReleaseAttack(const char *o, unsigned int n, int ax, int az, int strafe) { sent(5, n, 0); }
void StaticVoidSession_Shoot(const char *o, unsigned int n, int ax, int ay, int az) { sent(6, n, 0); }
void StaticVoidSession_Bash(const char *o, unsigned int n, int ax, int az) { sent(7, n, 0); }
void StaticVoidSession_Use(const char *o, unsigned int n, int slot, const char *item, int ax, int ay, int az) { sent(10, n, slot); }
void StaticVoidSession_Mount(const char *o, unsigned int n, const char *ridable) { sent(8, n, 0); }
void StaticVoidSession_Dismount(const char *o, unsigned int n) { sent(9, n, 0); }
void StaticVoidSession_Gather(const char *o, unsigned int n, int ax, int az) { sent(11, n, 0); }
