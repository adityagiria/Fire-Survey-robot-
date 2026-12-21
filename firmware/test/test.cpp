#include <cassert>
#include <cstdio>
unsigned long g_now=0; int g_pin[64]={0}; int g_pwm[64]={0}; unsigned long g_pulse=0;
#include "../rover/rover.ino"
static int fails=0;
#define CHECK(c,msg) do{ if(!(c)){printf("FAIL: %s\n",msg);fails++;} else printf("ok:   %s\n",msg);}while(0)
static void feed(const char* s){ btSerial.in += s; loop(); }
static bool leftFwd(){return g_pin[PIN_IN1]==1&&g_pin[PIN_IN2]==0;}
static bool leftRev(){return g_pin[PIN_IN1]==0&&g_pin[PIN_IN2]==1;}
static bool rightFwd(){return g_pin[PIN_IN3]==1&&g_pin[PIN_IN4]==0;}
static bool rightRev(){return g_pin[PIN_IN3]==0&&g_pin[PIN_IN4]==1;}
static bool stopped(){return g_pwm[PIN_ENA]==0&&g_pwm[PIN_ENB]==0&&!g_pin[PIN_IN1]&&!g_pin[PIN_IN2]&&!g_pin[PIN_IN3]&&!g_pin[PIN_IN4];}
int main(){
  setup(); CHECK(stopped(),"motors off at power-up");
  g_now=1000; feed("{\"type\":\"command\",\"leftPct\":35,\"rightPct\":35,\"enabled\":true,\"seq\":1}\n");
  CHECK(leftFwd()&&rightFwd(),"forward sets both sides forward");
  CHECK(g_pwm[PIN_ENA]==map(35,1,100,MIN_PWM,MAX_PWM)&&g_pwm[PIN_ENB]==g_pwm[PIN_ENA],"35% maps to the PWM range");
  g_now=1100; feed("{\"type\":\"command\",\"leftPct\":-35,\"rightPct\":-35,\"enabled\":true,\"seq\":2}\r\n");
  CHECK(leftRev()&&rightRev(),"reverse (CRLF line ending accepted)");
  g_now=1200; feed("{\"type\":\"command\",\"leftPct\":-35,\"rightPct\":35,\"enabled\":true,\"seq\":3}\n");
  CHECK(leftRev()&&rightFwd(),"turn left spins sides opposite");
  g_now=1300; feed("{\"type\":\"command\",\"leftPct\":150,\"rightPct\":150,\"enabled\":true,\"seq\":4}\n");
  CHECK(leftRev()&&rightFwd(),"out-of-range command (150) is ignored, previous drive kept");
  feed("{\"type\":\"command\",\"leftPct\":\"abc\",\"rightPct\":5,\"enabled\":true}\n");
  feed("garbage\n"); feed("Angle: 45 | Distance: 6.36 cm\n"); feed("{\"type\":\"telemetry\",\"leftPct\":5}\n");
  CHECK(leftRev()&&rightFwd(),"malformed / non-command lines are ignored");
  feed("{\"type\":\"command\",\"leftPct\":100,\"rightPct\":100,\"enabled\":false,\"seq\":5}\n");
  CHECK(stopped(),"enabled:false stops both motors even with 100% values");
  g_now=1400; feed("{\"type\":\"command\",\"leftPct\":100,\"rightPct\":100,\"enabled\":true,\"seq\":6}\n");
  CHECK(g_pwm[PIN_ENA]==MAX_PWM&&leftFwd(),"100% = MAX_PWM");
  g_now=1400+COMMAND_TIMEOUT_MS; loop(); CHECK(!stopped(),"no stop at exactly the timeout");
  g_now=1400+COMMAND_TIMEOUT_MS+1; loop(); CHECK(stopped(),"watchdog stops motors when commands stop");
  // obstacle guard
  g_now=2000; frontDistanceCm=10; frontSeenAt=g_now;
  feed("{\"type\":\"command\",\"leftPct\":50,\"rightPct\":50,\"enabled\":true,\"seq\":7}\n");
  CHECK(stopped(),"forward blocked by obstacle straight ahead");
  g_now=2100; frontSeenAt=g_now; feed("{\"type\":\"command\",\"leftPct\":-50,\"rightPct\":-50,\"enabled\":true,\"seq\":8}\n");
  CHECK(leftRev()&&rightRev(),"reverse still allowed with obstacle ahead");
  g_now=2200; frontSeenAt=g_now; feed("{\"type\":\"command\",\"leftPct\":-50,\"rightPct\":50,\"enabled\":true,\"seq\":9}\n");
  CHECK(leftRev()&&rightFwd(),"turning in place still allowed with obstacle ahead");
  g_now=3000; frontDistanceCm=10; frontSeenAt=1000; // stale reading (older than 700 ms)
  feed("{\"type\":\"command\",\"leftPct\":50,\"rightPct\":50,\"enabled\":true,\"seq\":10}\n");
  CHECK(leftFwd()&&rightFwd(),"stale obstacle reading does not block forever");
  // overlong line must not crash or act
  std::string longline="{\"type\":\"command\",\"leftPct\":-100,\"rightPct\":-100,\"enabled\":true,\"pad\":\""+std::string(300,'x')+"\"}\n";
  g_now=3100; feed(longline.c_str());
  CHECK(leftFwd()&&rightFwd(),"overlong line is dropped");
  // telemetry format
  btSerial.out.clear(); g_now=10000; g_pulse=2000; /* 2000us => 34.5 cm */ servoAngle=50; lastSweepAt=0;
  loop(); // sweep measures + idle telemetry
  printf("telemetry out: %s", btSerial.out.c_str());
  CHECK(btSerial.out.find("{\"type\":\"telemetry\",\"servoDeg\":-40,\"distanceCm\":34.5}")==0,"telemetry JSON matches dashboard protocol");
  btSerial.out.clear(); g_now=10300; g_pulse=0; servoAngle=60; loop(); // NO ECHO
  CHECK(btSerial.out.find("\"servoDeg\":-30}")!=std::string::npos&&btSerial.out.find("distanceCm")==std::string::npos,"no echo omits distanceCm");
  printf("%s (%d failed)\n", fails?"SOME TESTS FAILED":"ALL FIRMWARE LOGIC TESTS PASSED", fails); return fails?1:0;
}
