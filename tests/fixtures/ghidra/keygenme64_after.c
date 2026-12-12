// signature of wsprintfA at EXTERNAL:0000000b set: True
// ---- FUN_140001350 at 140001350
void FUN_140001350(HWND param_1)
{
  ulonglong uVar1;
  undefined4 uVar2;
  undefined1 auVar3 [15];
  undefined1 auVar4 [14];
  undefined1 auVar5 [14];
  undefined1 auVar6 [14];
  undefined1 auVar7 [15];
  undefined1 auVar8 [15];
  undefined1 auVar9 [15];
  undefined1 auVar10 [14];
  undefined1 auVar11 [15];
  undefined1 auVar12 [15];
  undefined1 auVar13 [13];
  undefined1 auVar14 [13];
  undefined1 auVar15 [15];
  undefined1 auVar16 [15];
  uint7 uVar17;
  undefined1 auVar18 [15];
  unkuint9 Var19;
  undefined1 auVar20 [15];
  undefined1 auVar21 [11];
  undefined1 auVar22 [15];
  undefined1 auVar23 [14];
  undefined1 auVar24 [13];
  undefined1 auVar25 [14];
  undefined1 auVar26 [14];
  undefined1 auVar27 [12];
  undefined8 uVar28;
  undefined8 uVar29;
  uint6 uVar30;
  uint5 uVar31;
  UINT UVar32;
  uint uVar33;
  ulonglong uVar34;
  char *lpText;
  int iVar35;
  uint uVar36;
  ulonglong uVar37;
  int iVar38;
  int iVar39;
  int iVar40;
  int iVar41;
  int iVar42;
  int iVar43;
  int iVar44;
  ushort uVar45;
  short sVar46;
  byte bVar48;
  ushort uVar47;
  byte bVar49;
  ushort uVar50;
  short sVar51;
  short sVar52;
  ushort uVar53;
  ushort uVar54;
  char local_88 [32];
  CHAR local_68 [32];
  undefined8 local_48;
  UVar32 = GetDlgItemTextA(param_1,0x6a,(LPSTR)&local_48,0x1a);
  if ((UVar32 == 0) || (UVar32 = GetDlgItemTextA(param_1,0x6b,local_68,0x20), UVar32 == 0)) {
    lpText = "Please enter a name and a serial.";
    UVar32 = 0;
    goto LAB_140001506;
  }
  uVar33 = lstrlenA((LPCSTR)&local_48);
  if ((int)uVar33 < 1) {
    uVar36 = 0x151;
  }
  else {
    if (uVar33 < 8) {
      uVar34 = 0;
      iVar35 = 0;
LAB_140001480:
      do {
        bVar48 = local_68[uVar34 + 0x20];
        iVar35 = (uint)(bVar48 >> 1) + iVar35 + (uint)bVar48 * (uint)bVar48;
        uVar34 = uVar34 + 1;
      } while (uVar33 != uVar34);
    }
    else {
      uVar34 = (ulonglong)(uVar33 & 0x7ffffff8);
      uVar37 = 0;
      iVar41 = 0;
      iVar42 = 0;
      iVar43 = 0;
      iVar44 = 0;
      iVar35 = 0;
      iVar38 = 0;
      iVar39 = 0;
      iVar40 = 0;
      do {
        uVar1 = *(ulonglong *)(local_68 + uVar37 + 0x20);
        uVar2 = *(undefined4 *)(local_68 + uVar37 + 0x24);
        auVar3._8_6_ = 0;
        auVar3._0_8_ = uVar1;
        auVar3[0xe] = (char)(uVar1 >> 0x38);
        auVar7._8_4_ = 0;
        auVar7._0_8_ = uVar1;
        auVar7[0xc] = (char)(uVar1 >> 0x30);
        auVar7._13_2_ = auVar3._13_2_;
        auVar8._8_4_ = 0;
        auVar8._0_8_ = uVar1;
        auVar8._12_3_ = auVar7._12_3_;
        auVar9._8_2_ = 0;
        auVar9._0_8_ = uVar1;
        auVar9[10] = (char)(uVar1 >> 0x28);
        auVar9._11_4_ = auVar8._11_4_;
        auVar11._8_2_ = 0;
        auVar11._0_8_ = uVar1;
        auVar11._10_5_ = auVar9._10_5_;
        auVar12[8] = (char)(uVar1 >> 0x20);
        auVar12._0_8_ = uVar1;
        auVar12._9_6_ = auVar11._9_6_;
        auVar18._7_8_ = 0;
        auVar18._0_7_ = auVar12._8_7_;
        Var19 = CONCAT81(SUB158(auVar18 << 0x40,7),(char)(uVar1 >> 0x18));
        auVar20._9_6_ = 0;
        auVar20._0_9_ = Var19;
        auVar21._1_10_ = SUB1510(auVar20 << 0x30,5);
        auVar21[0] = (char)(uVar1 >> 0x10);
        auVar22._11_4_ = 0;
        auVar22._0_11_ = auVar21;
        auVar15[2] = (char)(uVar1 >> 8);
        auVar15._0_2_ = (ushort)uVar1;
        auVar15._3_12_ = SUB1512(auVar22 << 0x20,3);
        uVar45 = (ushort)uVar1 & 0xff;
        auVar16._2_13_ = auVar15._2_13_;
        auVar16._0_2_ = uVar45;
        uVar53 = (ushort)Var19;
        auVar4._10_2_ = 0;
        auVar4._0_10_ = auVar16._0_10_;
        auVar4._12_2_ = uVar53;
        sVar52 = auVar21._0_2_;
        uVar30 = CONCAT42(auVar4._10_4_,sVar52);
        auVar23._6_8_ = 0;
        auVar23._0_6_ = uVar30;
        sVar51 = auVar15._2_2_;
        auVar10._4_2_ = sVar51;
        auVar10._0_4_ = auVar16._0_4_;
        auVar10._6_8_ = SUB148(auVar23 << 0x40,6);
        bVar49 = (byte)((uint)uVar2 >> 0x18);
        bVar48 = (byte)((uint)uVar2 >> 8);
        uVar47 = (ushort)uVar2 & 0xff;
        uVar17 = (uint7)(ushort)uVar2 & 0xffffffffff00ff;
        auVar13._7_5_ = 0;
        auVar13._0_7_ = uVar17;
        auVar13[0xc] = bVar49;
        uVar54 = (ushort)(byte)((uint)uVar2 >> 0x10);
        uVar31 = CONCAT32(auVar13._10_3_,uVar54);
        auVar24._5_8_ = 0;
        auVar24._0_5_ = uVar31;
        uVar36 = (uint)uVar17;
        auVar14[4] = bVar48;
        auVar14._0_4_ = uVar36;
        auVar14[5] = 0;
        auVar14._6_7_ = SUB137(auVar24 << 0x40,6);
        sVar46 = uVar53 * uVar53;
        auVar27._2_2_ = auVar12._8_2_ * auVar12._8_2_;
        auVar27._0_2_ = sVar46;
        auVar27._4_8_ = 0;
        auVar5._12_2_ = sVar46;
        auVar5._0_12_ = auVar27 << 0x30;
        uVar28 = CONCAT44(auVar5._10_4_,CONCAT22(sVar52 * sVar52,sVar46));
        auVar25._6_8_ = 0;
        auVar25._0_6_ = (uint6)((ulonglong)uVar28 >> 0x10);
        uVar50 = (ushort)bVar49 * (ushort)bVar49;
        auVar6._12_2_ = uVar50;
        auVar6._0_12_ = ZEXT212(uVar50) << 0x30;
        uVar29 = CONCAT44(auVar6._10_4_,CONCAT22(uVar54 * uVar54,uVar50));
        auVar26._6_8_ = 0;
        auVar26._0_6_ = (uint6)((ulonglong)uVar29 >> 0x10);
        iVar41 = iVar41 + ((auVar16._0_4_ & 0xffff) >> 1) + (uint)(ushort)(uVar45 * uVar45);
        iVar42 = iVar42 + (auVar10._4_4_ >> 1) +
                 (int)CONCAT82(SUB148(auVar25 << 0x40,6),sVar51 * sVar51);
        iVar43 = iVar43 + ((uint)uVar30 >> 1) + (int)((ulonglong)uVar28 >> 0x10);
        iVar44 = iVar44 + (uint)(uVar53 >> 1) + (auVar5._10_4_ >> 0x10);
        iVar35 = iVar35 + (uVar36 >> 1) + (uint)(ushort)(uVar47 * uVar47);
        iVar38 = iVar38 + (auVar14._4_4_ >> 1) +
                 (int)CONCAT82(SUB148(auVar26 << 0x40,6),(ushort)bVar48 * (ushort)bVar48);
        iVar39 = iVar39 + ((uint)uVar31 >> 1) + (int)((ulonglong)uVar29 >> 0x10);
        iVar40 = iVar40 + (uint)(bVar49 >> 1) + (auVar6._10_4_ >> 0x10);
        uVar37 = uVar37 + 8;
      } while (uVar34 != uVar37);
      iVar35 = iVar40 + iVar44 + iVar38 + iVar42 + iVar39 + iVar43 + iVar35 + iVar41;
      if ((uVar33 & 0x7ffffff8) != uVar33) goto LAB_140001480;
    }
    uVar36 = iVar35 * uVar33 ^ 0x151;
  }
  wsprintfA(local_88,"%u-%X",uVar36,uVar33 * 100);
  iVar35 = lstrcmpA(local_88,local_68);
  if (iVar35 == 0) {
    lpText = "Well done! Now write a keygen :)";
    UVar32 = 0x40;
  }
  else {
    lpText = "Sorry, wrong serial. Try again!";
    UVar32 = 0x10;
  }
LAB_140001506:
  MessageBoxA(param_1,lpText,"KeygenMe 64",UVar32);
  return;
}
