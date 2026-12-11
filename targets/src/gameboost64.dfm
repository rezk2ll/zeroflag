object MainForm: TMainForm
  Caption = 'GameBoost 64'
  OnCreate = FormCreate
  object MainMenu1: TMainMenu
    object File1: TMenuItem
      Caption = '&File'
      object Exit1: TMenuItem
        Caption = 'E&xit'
        OnClick = Exit1Click
      end
    end
    object Mode1: TMenuItem
      Caption = '&Mode'
      object Normal1: TMenuItem
        Caption = '&Normal'
        OnClick = Normal1Click
      end
      object Fast1: TMenuItem
        Caption = '&Fast'
        OnClick = Fast1Click
      end
      object Fastest1: TMenuItem
        Caption = 'F&astest'
        OnClick = Fastest1Click
      end
    end
    object Help1: TMenuItem
      Caption = '&Help'
      object Register1: TMenuItem
        Caption = '&Register...'
        OnClick = Register1Click
      end
      object About1: TMenuItem
        Caption = '&About'
        OnClick = About1Click
      end
    end
  end
end
