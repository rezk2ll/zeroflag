// "%u-%X" at 14000f061 is used at 1400014b1
// ---- FUN_140001350 at 140001350
void FUN_140001350(HWND param_1)
{
  UINT UVar1;
  uint uVar2;
  int iVar3;
  ulonglong uVar4;
  char *lpText;
  ulonglong uVar5;
  CHAR local_88 [32];
  CHAR local_68 [32];
  CHAR local_48 [48];
  UVar1 = GetDlgItemTextA(param_1,0x6a,local_48,0x1a);
  if ((UVar1 == 0) || (UVar1 = GetDlgItemTextA(param_1,0x6b,local_68,0x20), UVar1 == 0)) {
    lpText = "Please enter a name and a serial.";
    UVar1 = 0;
    goto LAB_140001506;
  }
  uVar2 = lstrlenA(local_48);
  if (0 < (int)uVar2) {
    if (uVar2 < 8) {
      uVar4 = 0;
    }
    else {
      uVar4 = (ulonglong)(uVar2 & 0x7ffffff8);
      uVar5 = 0;
      do {
        uVar5 = uVar5 + 8;
      } while (uVar4 != uVar5);
      if ((uVar2 & 0x7ffffff8) == uVar2) goto LAB_1400014ad;
    }
    do {
      uVar4 = uVar4 + 1;
    } while (uVar2 != uVar4);
  }
LAB_1400014ad:
  wsprintfA(local_88,"%u-%X");
  iVar3 = lstrcmpA(local_88,local_68);
  if (iVar3 == 0) {
    lpText = "Well done! Now write a keygen :)";
    UVar1 = 0x40;
  }
  else {
    lpText = "Sorry, wrong serial. Try again!";
    UVar1 = 0x10;
  }
LAB_140001506:
  MessageBoxA(param_1,lpText,"KeygenMe 64",UVar1);
  return;
}
