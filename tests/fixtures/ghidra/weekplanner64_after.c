// signature of wsprintfA at EXTERNAL:00000011 set: True
// type declared: Registration
// type declared: Product
// 1400150c4 is now: Registration g_reg (132 bytes)
// 140015040 is now: char[64] g_in_name (64 bytes)
// 140015080 is now: char[64] g_in_serial (64 bytes)
// 140015150 is now: char[64] g_about_name (64 bytes)
// 140015190 is now: char[64] g_work (64 bytes)
// 140015030 is now: char[4] g_product (4 bytes)
// 140015000 is now: Product * g_table (8 bytes)
// 140001620 is now: int CountLetters(void) (True)
// 140001650 is now: void ToUpper(char * s) (True)
// 140001750 is now: uint ProductConstant(void) (True)
// 140001690 is now: void MakeSerial(char * out) (True)
// 140001290 is now: int CheckSerial(void) (True)
// ---- CheckSerial at 140001290
int CheckSerial(void)
{
  uint uVar1;
  int iVar2;
  char local_58 [64];
  lstrcpynA(g_reg.name,g_in_name,0x40);
  g_reg.letters = CountLetters();
  uVar1 = 0xffffffff;
  if (2 < g_reg.letters) {
    lstrcpyA(g_about_name,g_reg.name);
    lstrcpynA(g_reg.serial,g_in_serial,0x40);
    ToUpper(g_reg.serial);
    MakeSerial(local_58);
    iVar2 = lstrcmpA(local_58,g_reg.serial);
    uVar1 = (uint)(iVar2 == 0);
  }
  return uVar1;
}
// ---- CountLetters at 140001620
int CountLetters(void)
{
  int iVar1;
  Registration *pRVar2;
  iVar1 = 0;
  pRVar2 = &g_reg;
  do {
    if (pRVar2->name[0] != ' ') {
      if (pRVar2->name[0] == '\0') {
        return iVar1;
      }
      iVar1 = iVar1 + 1;
    }
    pRVar2 = (Registration *)(pRVar2->name + 1);
  } while( true );
}
// ---- ToUpper at 140001650
void ToUpper(char *s)
{
  char cVar1;
  cVar1 = *s;
  while (cVar1 != '\0') {
    if ((byte)(cVar1 + 0x9fU) < 0x1a) {
      *s = cVar1 + -0x20;
    }
    cVar1 = s[1];
    s = s + 1;
  }
  return;
}
// ---- MakeSerial at 140001690
void MakeSerial(char *out)
{
  byte *pbVar1;
  uint uVar2;
  uint a;
  char *pcVar3;
  char local_38 [16];
  uVar2 = ProductConstant();
  pcVar3 = g_work;
  lstrcpyA(g_work,g_reg.name);
  ToUpper(g_work);
  if (g_work[0] == '\0') {
    a = 0;
  }
  else {
    a = 0;
    do {
      if (*pcVar3 != 0x20) {
        a = (a + (byte)*pcVar3 * uVar2) - 1;
      }
      pbVar1 = (byte *)(pcVar3 + 1);
      pcVar3 = pcVar3 + 1;
    } while (*pbVar1 != 0);
  }
  lstrcpyA(out,"WPK-");
  wsprintfA(local_38,"%lu",a);
  lstrcatA(out,local_38);
  return;
}
// ---- ProductConstant at 140001750
uint ProductConstant(void)
{
  Product *pPVar1;
  if ((g_table->abbr[0] != g_product[0]) || (pPVar1 = g_table, g_table->abbr[1] != g_product[1])) {
    if ((g_table[1].abbr[0] == g_product[0]) && (g_table[1].abbr[1] == g_product[1])) {
      pPVar1 = g_table + 1;
    }
    else if ((g_table[2].abbr[0] == g_product[0]) && (g_table[2].abbr[1] == g_product[1])) {
      pPVar1 = g_table + 2;
    }
    else if ((g_table[3].abbr[0] == g_product[0]) && (g_table[3].abbr[1] == g_product[1])) {
      pPVar1 = g_table + 3;
    }
    else {
      if (g_table[4].abbr[0] != g_product[0]) {
        return 0x100;
      }
      if (g_table[4].abbr[1] != g_product[1]) {
        return 0x100;
      }
      pPVar1 = g_table + 4;
    }
  }
  return pPVar1->k;
}
