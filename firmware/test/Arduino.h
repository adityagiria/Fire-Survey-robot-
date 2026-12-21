#pragma once
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <stdio.h>
#include <string>
#define HIGH 1
#define LOW 0
#define OUTPUT 1
#define INPUT 0
#define F(x) x
typedef unsigned char byte;
extern unsigned long g_now; extern int g_pin[64]; extern int g_pwm[64]; extern unsigned long g_pulse;
inline unsigned long millis(){return g_now;}
inline void pinMode(uint8_t,uint8_t){}
inline void digitalWrite(uint8_t p,uint8_t v){g_pin[p]=v;}
inline void analogWrite(uint8_t p,int v){g_pwm[p]=v;}
inline void delayMicroseconds(unsigned){}
inline unsigned long pulseIn(uint8_t,uint8_t,unsigned long){return g_pulse;}
inline long map(long x,long a,long b,long c,long d){return (x-a)*(d-c)/(b-a)+c;}
using std::abs;
