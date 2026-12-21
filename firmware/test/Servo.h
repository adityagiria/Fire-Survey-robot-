#pragma once
#include "Arduino.h"
struct Servo{int pos=0; void attach(int){} void write(int a){pos=a;}};
