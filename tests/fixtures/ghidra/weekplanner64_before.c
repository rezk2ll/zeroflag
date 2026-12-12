// ---- FUN_140001290 at 140001290
/* WARNING: Globals starting with '_' overlap smaller symbols at the same address */
ulonglong FUN_140001290(void)
{
  int iVar1;
  ulonglong uVar2;
  CHAR local_58 [64];
  lstrcpynA(&DAT_1400150c4,&DAT_140015040,0x40);
  _DAT_140015144 = FUN_140001620();
  uVar2 = 0xffffffff;
  if (2 < _DAT_140015144) {
    lstrcpyA(&DAT_140015150,&DAT_1400150c4);
    lstrcpynA(&DAT_140015104,&DAT_140015080,0x40);
    FUN_140001650(&DAT_140015104);
    FUN_140001690(local_58);
    iVar1 = lstrcmpA(local_58,&DAT_140015104);
    uVar2 = (ulonglong)(iVar1 == 0);
  }
  return uVar2;
}
// ---- FUN_140001620 at 140001620
int FUN_140001620(void)
{
  int iVar1;
  char *pcVar2;
  iVar1 = 0;
  pcVar2 = &DAT_1400150c4;
  do {
    if (*pcVar2 != ' ') {
      if (*pcVar2 == '\0') {
        return iVar1;
      }
      iVar1 = iVar1 + 1;
    }
    pcVar2 = pcVar2 + 1;
  } while( true );
}
// ---- FUN_140001650 at 140001650
void FUN_140001650(char *param_1)
{
  char cVar1;
  cVar1 = *param_1;
  while (cVar1 != '\0') {
    if ((byte)(cVar1 + 0x9fU) < 0x1a) {
      *param_1 = cVar1 + -0x20;
    }
    cVar1 = param_1[1];
    param_1 = param_1 + 1;
  }
  return;
}
// ---- FUN_140001690 at 140001690
void FUN_140001690(LPSTR param_1)
{
  char *pcVar1;
  undefined1 *puVar2;
  CHAR local_38 [16];
  FUN_140001750();
  puVar2 = &DAT_140015190;
  lstrcpyA(&DAT_140015190,&DAT_1400150c4);
  FUN_140001650(&DAT_140015190);
  if (DAT_140015190 != '\0') {
    do {
      pcVar1 = puVar2 + 1;
      puVar2 = puVar2 + 1;
    } while (*pcVar1 != '\0');
  }
  lstrcpyA(param_1,"WPK-");
  wsprintfA(local_38,"%lu");
  lstrcatA(param_1,local_38);
  return;
}
// ---- FUN_140001750 at 140001750
undefined4 FUN_140001750(void)
{
  undefined *puVar1;
  if ((*PTR_DAT_140015000 != DAT_140015030) ||
     (puVar1 = PTR_DAT_140015000, PTR_DAT_140015000[1] != DAT_140015031)) {
    if ((PTR_DAT_140015000[8] == DAT_140015030) && (PTR_DAT_140015000[9] == DAT_140015031)) {
      puVar1 = PTR_DAT_140015000 + 8;
    }
    else if ((PTR_DAT_140015000[0x10] == DAT_140015030) &&
            (PTR_DAT_140015000[0x11] == DAT_140015031)) {
      puVar1 = PTR_DAT_140015000 + 0x10;
    }
    else if ((PTR_DAT_140015000[0x18] == DAT_140015030) &&
            (PTR_DAT_140015000[0x19] == DAT_140015031)) {
      puVar1 = PTR_DAT_140015000 + 0x18;
    }
    else {
      if (PTR_DAT_140015000[0x20] != DAT_140015030) {
        return 0x100;
      }
      if (PTR_DAT_140015000[0x21] != DAT_140015031) {
        return 0x100;
      }
      puVar1 = PTR_DAT_140015000 + 0x20;
    }
  }
  return *(undefined4 *)(puVar1 + 4);
}
