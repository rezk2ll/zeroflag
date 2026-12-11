object MainForm: TMainForm
  Caption = 'SpyGuard 64'
  OnCreate = FormCreate
  object MainMenu1: TMainMenu
    object File1: TMenuItem
      Caption = '&File'
      object Exit1: TMenuItem
        Caption = 'E&xit'
        OnClick = Exit1Click
      end
    end
    object Help1: TMenuItem
      Caption = '&Help'
      object About1: TMenuItem
        Caption = '&About'
        OnClick = About1Click
      end
    end
  end
  object btnScan: TButton
    Left = 20
    Top = 50
    Caption = 'Scan now'
    OnClick = btnScanClick
  end
  object btnUpdate: TButton
    Left = 140
    Top = 50
    Caption = 'Update'
    OnClick = btnUpdateClick
  end
  object btnQuarantine: TButton
    Left = 260
    Top = 50
    Caption = 'Quarantine'
    OnClick = btnQuarantineClick
  end
  object lblStatus: TLabel
    Left = 20
    Top = 16
    Caption = 'Protection: active'
  end
end
