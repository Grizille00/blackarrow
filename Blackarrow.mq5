//+------------------------------------------------------------------+
//|                                                   Blackarrow.mq5 |
//|                                 Copyright 2023, Fern Enterprise. |
//|                                           https://www.fernhub.ai |
//+------------------------------------------------------------------+
#property copyright "Copyright 2023, Fern Enterprise."
#property link      "https://www.fernhub.ai"
#property version   "1.00"



#include <Trade\Trade.mqh>


input double sl=1;
input double lot_size = 0.2;
//---
int    ExtHandle=0;
bool   ExtHedging=false;
CTrade ExtTrade;

#define MA_MAGIC 12345761

int AOHandle,RVIHandle,OSMAHandle;
double AOBuffer[],rviBuffer[],signalBuffer[],OSMABuffer[];
bool spike=true;
bool uptick,lowtick;
int MFIGrad,MFIPrevGrad;



int rates=6;
int input total_trades=3;
input double base_profit=2;
input double change_rate = 0.25;
bool bt,st;


double input ROOT_BALANCE=100;

double base_balance=ROOT_BALANCE;
double base_lot = lot_size;
double ext_lvl;
bool sell,buy,slum_sell;

input float Base1_Entry=1;
input float Base2_Entry = 0.7;
input float Base3_Entry=0.5;
input float Base4_Entry=0.3;
input float Base5_Entry=0.2;


double buy_prof;





//+------------------------------------------------------------------+
//| Expert initialization function                                   |
//+------------------------------------------------------------------+
int OnInit()
  {
//---
   ExtHedging=((ENUM_ACCOUNT_MARGIN_MODE)AccountInfoInteger(ACCOUNT_MARGIN_MODE)==ACCOUNT_MARGIN_MODE_RETAIL_HEDGING);
   ExtTrade.SetExpertMagicNumber(MA_MAGIC);
   ExtTrade.SetMarginMode();
   ExtTrade.SetTypeFillingBySymbol(Symbol());

   AOHandle = iAC(_Symbol,PERIOD_M1);
   RVIHandle = iMACD(_Symbol,PERIOD_M5,12,26,9,PRICE_CLOSE);
   OSMAHandle = iOsMA(_Symbol,PERIOD_M5,12,26,9,PRICE_CLOSE);


//---
   return(INIT_SUCCEEDED);
  }
//+------------------------------------------------------------------+
//| Expert deinitialization function                                 |
//+------------------------------------------------------------------+
void OnDeinit(const int reason)
  {
//---

  }
//+------------------------------------------------------------------+
//| Expert tick function                                             |
//+------------------------------------------------------------------+
void OnTick()
  {
//---
   CopyBuffer(AOHandle,0,0,rates,AOBuffer);
   CopyBuffer(RVIHandle,0,0,rates,rviBuffer);
   CopyBuffer(RVIHandle,1,0,rates,signalBuffer);
   CopyBuffer(OSMAHandle,0,0,rates,OSMABuffer);
   ArraySetAsSeries(AOBuffer,true);
   ArraySetAsSeries(rviBuffer,true);
   ArraySetAsSeries(signalBuffer,true);
   ArraySetAsSeries(OSMABuffer,true);

   if(PositionSelect(_Symbol))
      CheckForClose();
   else
      CheckAO();
   CheckForOpen();

  }
//+------------------------------------------------------------------+


//+------------------------------------------------------------------+
//|                                                                  |
//+------------------------------------------------------------------+
bool checkpoint(double val)
  {
   if(val>0 && val<0.2 || val<0 && val>-0.2)
     {
      return true;
     }
   return false;
  }


//+------------------------------------------------------------------+
//| Check for open position conditions                               |
//+------------------------------------------------------------------+
void CheckForOpen(void)
  {
   MqlRates rt[2];
   ENUM_ORDER_TYPE signal=WRONG_VALUE;

   double bid = SymbolInfoDouble(_Symbol,SYMBOL_BID);
   double ask = SymbolInfoDouble(_Symbol,SYMBOL_ASK);
   double stop = ask + sl;
   double tprof = 0;

  
   if(spike)
     {

      if(uptick && lowtick)
        {
         sell=true;
         ext_lvl= base_profit*Base3_Entry*total_trades*base_lot;
         Print("Entry 1");
        }


      if((AOBuffer[0]<-2 && AOBuffer[0]<AOBuffer[1] && AOBuffer[1]<0 && AOBuffer[2]>0 && AOBuffer[2]<AOBuffer[3]))
        {
         sell=true;
         ext_lvl= base_profit*Base3_Entry*total_trades*base_lot;
         Print("Entry 2");
        }

      /*

      if((AOBuffer[0]<AOBuffer[1] && AOBuffer[1]<AOBuffer[2] && AOBuffer[2]>2 && rviBuffer[0]<signalBuffer[0]))
        {
         sell=true;
         ext_lvl= base_profit*Base1_Entry*total_trades*base_lot;
        }
        */


      if((checkpoint(AOBuffer[0]) && checkpoint(AOBuffer[1]) && checkpoint(AOBuffer[2])))
        {
         buy=true;
         ext_lvl= base_profit*Base2_Entry*total_trades*base_lot;
         Print("Entry 3::BUY");
        }



      if((AOBuffer[0]<AOBuffer[1] && AOBuffer[1]>AOBuffer[2] && AOBuffer[1]<0))
        {
         sell=true;
         ext_lvl= base_profit*Base1_Entry*total_trades*base_lot;
         Print("Entry 4");
        }



      if((AOBuffer[0]<AOBuffer[1] && AOBuffer[1]<AOBuffer[2] && AOBuffer[2]<AOBuffer[3] && AOBuffer[3]>AOBuffer[4] && AOBuffer[4]>AOBuffer[5]))
        {
         buy=true;
         ext_lvl= base_profit*Base3_Entry*total_trades*base_lot;
         Print("Entry 5::BUY");
        }


     }
   if(sell || slum_sell)
     {
     if(rviBuffer[0]<signalBuffer[0])
       {
        signal=ORDER_TYPE_SELL;
       }
      
      spike=false;
      uptick=false;
      lowtick=false;
      sell=false;
      
     }
     
   if(slum_sell)
     {
      signal=ORDER_TYPE_SELL;
      slum_sell=false;
     }

   if(buy)
     {
       if(rviBuffer[0]>signalBuffer[0])
       {
        signal=ORDER_TYPE_BUY;
       }
      spike=false;
      uptick=false;
      lowtick=false;
      buy=false;
      stop = bid-10;
      // tprof = ask+1;
     }

//--- additional checking
   if(signal!=WRONG_VALUE)
     {

      if(TerminalInfoInteger(TERMINAL_TRADE_ALLOWED) && Bars(_Symbol,_Period)>100)
         for(int i=0; i<total_trades; i++)
           {
            ExtTrade.PositionOpen(_Symbol,signal,base_lot,
                                  SymbolInfoDouble(_Symbol,signal==ORDER_TYPE_SELL ? SYMBOL_BID:SYMBOL_ASK),stop,tprof);
           }

     }
//---
  }








//+------------------------------------------------------------------+
//| Check for close position conditions                               |
//+------------------------------------------------------------------+
void CheckForClose(void)
  {
   bool signal=false;
   long type=PositionGetInteger(POSITION_TYPE);
   double profit = PositionGetDouble(POSITION_PROFIT);
   if(type==(long)POSITION_TYPE_SELL)
     {
      if(profit>ext_lvl)
        {
         signal=true;
        }
     }
   if(type==(long)POSITION_TYPE_BUY)
     {
      if(profit>0)
        {
         if(buy_prof == 0)
           {
            buy_prof = profit;
           }
         Print("Trail Profit:",profit/buy_prof);
         if(profit/buy_prof<0.7)
           {
            signal=true;
            slum_sell=true;
           }
         if(profit>buy_prof)
           {
            buy_prof = profit;
            
           }
        }

     }
//--- additional checking
   if(signal)
     {
      if(TerminalInfoInteger(TERMINAL_TRADE_ALLOWED) && Bars(_Symbol,_Period)>100)
         ExtTrade.PositionClose(_Symbol,3);
     }
  }

//+------------------------------------------------------------------+




//+------------------------------------------------------------------+
//|                                                                  |
//+------------------------------------------------------------------+
void CheckAO()
  {
   if(AOBuffer[0]>0)
     {
      spike=true;
     }
   if(AOBuffer[1]>2)
     {
      uptick=true;
     }

   if(AOBuffer[1]<-2)
     {
      lowtick=true;
     }
  }
//+------------------------------------------------------------------+


//+------------------------------------------------------------------+
//|                                                                  |
//+------------------------------------------------------------------+
void OnTradeTransaction(const MqlTradeTransaction& trans,
                        const MqlTradeRequest& request,
                        const MqlTradeResult& result)
  {
   double profit = AccountInfoDouble(ACCOUNT_BALANCE);
   if(profit/base_balance>1+change_rate)
     {
      base_balance = profit;
      base_lot += 0.1;
     }
  }
//+------------------------------------------------------------------+
