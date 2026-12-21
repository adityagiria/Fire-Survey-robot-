#pragma once
#include "Arduino.h"
struct SoftwareSerial{
  std::string in, out;
  SoftwareSerial(uint8_t,uint8_t){}
  void begin(long){}
  int available(){return (int)in.size();}
  int read(){int c=(unsigned char)in[0]; in.erase(0,1); return c;}
  void print(const char*s){out+=s;}
  void print(long v){out+=std::to_string(v);}
  void print(int v){out+=std::to_string(v);}
  void print(float v,int d){char b[32];snprintf(b,sizeof b,"%.*f",d,v);out+=b;}
  void println(char c){out+=c; out+="\r\n";}
};
